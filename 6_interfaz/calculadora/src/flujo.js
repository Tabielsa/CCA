// Logica de flujo de la calculadora, sin React (se verifica en Node con verificar.mjs).
// No calcula CCA: decide que mostrar, de donde viene cada valor y como pasa una cifra
// de un paso al siguiente.
import { conciliarEjes } from "../../../motor/index.js";
import { proyector, area, distPuntoLinea } from "../../../7_visualizacion/geometria.js";
import { C as COLOR } from "../../../7_visualizacion/estiloBase.js";

export const VIAS_EMISORAS = { sur: "Emisor Sur", cat: "Emisor Catalogado", apev: "Emisor APEV" };

const ESTADO = { admisible_preliminar: "admisible en forma preliminar", indeterminado: "indeterminado", no_admisible: "no admisible" };

/**
 * Cifra que la receptora recibe del ultimo calculo emisor. Solo si genero m2
 * (un emisor no admisible no genera CCA y no traspasa nada).
 * @param ultimo { via, r } ultimo calculo de una via emisora, o null
 */
export function cifraTraspaso(ultimo) {
  const m2 = ultimo?.r?.resultado_m2;
  if (!ultimo || !(m2 > 0) || !VIAS_EMISORAS[ultimo.via]) return null;
  const smp = ultimo.r.parcela?.smp;
  return {
    valor: m2,
    tipo: "calculo",
    procedencia: `${VIAS_EMISORAS[ultimo.via]}${smp ? `, parcela ${smp}` : ""}, ${ESTADO[ultimo.r.validacion.estado]}`,
  };
}

/** Cifra que usa la receptora: la del usuario, o la sugerida del calculo anterior, o ninguna (estado vacio). */
export function cifraEfectiva(e, traspaso) {
  if (Number(e?.cca_m2) > 0) return { valor: Number(e.cca_m2), origen: "usuario" };
  if (traspaso) return { valor: traspaso.valor, origen: "calculo_anterior", procedencia: traspaso.procedencia };
  return { valor: null, origen: "vacio" };
}

// Que campo del formulario completa cada valor que el motor toma del indice parcelario
const CAMPO = {
  poligono_emisor: "poligono",
  zona_excluida: "declaraciones.zona_excluida",
  eje: "eje",
  frente_sobre_eje: "frente_sobre_eje",
  plano_limite_ue_m: "plano_limite_ue_m",
  catalogado: "exclusiones.tiene_catalogado",
  en_microcentro: "en_microcentro",
  poligono_apev: "poligono",
};
const TIPO = (art) => (/oficial/i.test(art) ? "oficial" : /indicio/i.test(art) ? "indicio" : "estimado");

// Lo que se declara sobre los linderos: vale para una parcela (o un englobe) y para ninguna otra
const DE_LINDEROS = ["contexto", "lado_lindero_em", "altura_lindero_em_m", "lindero_catalogado"];

/** Cambia la parcela principal. Si es otra parcela, se descarta lo que era de la anterior: englobe, frente,
 *  superficie, linderos, exclusiones de la receptora, consolidado mas alto de la manzana y los valores tomados de su registro (eje, poligono, plano limite...), aunque se hubieran confirmado.
 *  El mismo SMP escrito de otra forma (45-86-9 por 045-086-009) no borra nada. */
export function conOtraParcela(e, smp, norm = (s) => s) {
  const antes = e?.parcela?.smp, misma = antes != null && smp != null && (norm(antes) ?? antes) === (norm(smp) ?? smp);
  if (misma || (antes == null && !e?.parcela?.englobe?.length)) return { ...e, parcela: { ...e?.parcela, smp } };
  const out = structuredClone({ ...e, parcela: { smp } });
  for (const ruta of [...new Set([...Object.values(CAMPO), "calle_por_contexto", "plano_limite_consolidado_mas_alto_m", ...DE_LINDEROS, ...EXCLUSIONES_REC.map(([k]) => `exclusiones.${k}`)])]) {
    const ks = ruta.split("."), ult = ks.pop();
    const padre = ks.reduce((o, k) => (o == null ? undefined : o[k]), out);
    if (padre && ult in padre) delete padre[ult];
  }
  return out;
}

/** Cambia las parcelas del englobe. El frente y los linderos eran de otro conjunto: se descartan. La manzana es la misma. */
export function conEnglobe(e, lista) {
  const resto = Object.fromEntries(Object.entries(e).filter(([k]) => !DE_LINDEROS.includes(k)));
  return { ...resto, parcela: { ...e.parcela, englobe: lista.length ? lista : undefined, frente_m: undefined } };
}

/** Sugerencias editables a partir de lo que el motor infirio (parametros "parcelario.*" de la traza). */
export function sugerenciasDesdeTraza(r) {
  const s = {};
  for (const p of r?.parametros ?? []) {
    const k = p.clave.startsWith("parcelario.") ? p.clave.slice(11) : null;
    if (k && CAMPO[k]) s[CAMPO[k]] = { valor: p.valor, procedencia: p._art, tipo: TIPO(p._art) };
  }
  return s;
}

/** Uso sugerido a partir de la tipologia (Dec. 129/25 Anexo I art. 8). */
export function sugerenciaUso(M, tipologia) {
  if (!tipologia) return null;
  const U = M.p.emisor_catalogado.uso;
  const v = U.residencial.includes(tipologia) ? "residencial" : U.no_residencial.includes(tipologia) ? "no_residencial" : null;
  return v && { valor: v, tipo: "estimado", procedencia: `Según la tipología ${tipologia} (${U._art})` };
}

/** Lee un valor por ruta "a.b" */
export const leer = (o, ruta) => ruta.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);

/** Entrada que va al motor: lo del usuario y, donde no hay, lo sugerido por la interfaz (no lo que sugiere el motor, que ya lo resuelve el). */
export function entradaConSugerenciasUI(via, e, M, extra = {}) {
  if (via === "apev" && e.parcela?.superficie_parcela_m2 === undefined && extra.superficie) {
    return { ...e, parcela: { ...e.parcela, superficie_parcela_m2: extra.superficie.valor } };
  }
  if (via === "rec" && e.parcela?.frente_m === undefined) {
    const f = sugerenciaFrente(M, e);
    if (f) return { ...e, parcela: { ...e.parcela, frente_m: f.valor } };
  }
  if (via === "cat" && e.uso === undefined) {
    const u = sugerenciaUso(M, e.tipologia);
    if (u) return { ...e, uso: u.valor };
  }
  return e;
}

/**
 * Ejes para el desplegable de la receptora, filtrados por la cifra de CCA.
 * visibles: los que podrian absorberla (indeterminado; "cabe" no se afirma nunca).
 * descartados: los que no, con el motivo y el articulo.
 */
export function ejesParaCifra(M, e, cifra) {
  const todos = conciliarEjes(M, {
    cca_m2: cifra?.valor ?? null,
    frente_m: e?.parcela?.frente_m,
    contexto: e?.contexto,
    plano_limite_ue_m: e?.plano_limite_ue_m,
  });
  return { todos, visibles: todos.filter((x) => x.respuesta !== "no_cabe"), descartados: todos.filter((x) => x.respuesta === "no_cabe") };
}

// ---------------------------------------------------------------------------
// Resultado en un box unico

const FALLAN = ["no_cumple", "indeterminado"];          // cambian la respuesta: siempre visibles
const PASAN = ["cumple", "aplicada"];                    // se resumen

/** Separa los chequeos: los que fallan van siempre a la vista; los que pasan, resumidos. */
export function partirChequeos(r) {
  const x = r?.restricciones ?? [];
  return {
    fallan: x.filter((c) => FALLAN.includes(c.estado)).sort((a, b) => FALLAN.indexOf(a.estado) - FALLAN.indexOf(b.estado)),
    pasan: x.filter((c) => PASAN.includes(c.estado)),
    otras: x.filter((c) => !FALLAN.includes(c.estado) && !PASAN.includes(c.estado)),
  };
}

const NORMA_PRINCIPAL = {
  emisor_sur: "CUR 10.1.3.1 y Res. 98/26",
  emisor_catalogado: "CUR 10.1.3.2.2",
  emisor_apev: "CUR 10.13",
  parcela_receptora: "CUR 10.1.4.2",
};
const TERRITORIO = {
  estimada: "pertenencia estimada desde el Plano 10.1 reconstruido",
  estimada_fuera: "fuera de polígonos y ejes, según el Plano 10.1 reconstruido",
  indeterminada_por_borde: "pertenencia indeterminada por borde dudoso",
  declarada: "pertenencia declarada por el usuario",
};
const fmt0 = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Una linea de procedencia: de donde sale la cifra. Sin puntos separadores. */
export function lineaProcedencia(r, cifra) {
  if (!r) return "";
  const partes = [
    `${NORMA_PRINCIPAL[r.regimen] ?? "CUR 10.1"}, parámetros ${r.version_parametros.params.version}`,
    r.parcela?.smp ? `parcela ${r.parcela.smp}` : "sin parcela identificada",
  ];
  if (r.elegibilidad_territorial) partes.push(TERRITORIO[r.elegibilidad_territorial.estado]);
  if (cifra) {
    partes.push(cifra.origen === "vacio" ? "sin cifra de CCA a ubicar"
      : cifra.origen === "usuario" ? `CCA a ubicar ${fmt0(cifra.valor)} m² cargada a mano`
      : `CCA a ubicar ${fmt0(cifra.valor)} m² del cálculo anterior`);
  }
  return partes.join(", ");
}

// ---------------------------------------------------------------------------
// Frente medido como sugerencia (receptora): sale del parcelario, editable

export function sugerenciaFrente(M, e) {
  const smps = [e?.parcela?.smp, ...(e?.parcela?.englobe ?? [])].filter(Boolean);
  const Ps = smps.map((s) => M?.parcela?.(s));
  if (!Ps.length || !Ps.every((P) => P?.frente_geom_m)) return null;
  const valor = Math.round(Ps.reduce((a, P) => a + P.frente_geom_m, 0) * 100) / 100;
  return { valor, tipo: "medido", procedencia: smps.length > 1
    ? `Suma de los frentes medidos de ${smps.length} parcelas (${Ps.map((P) => P.frente_geom_m).join(" + ")} m), medición de gabinete`
    : Ps[0].poligono_receptor
      ? "Medido sobre el parcelario CUR: lados que no comparte con otra parcela, medición de gabinete que no reemplaza la mensura"
      : "Medido sobre el parcelario CUR, medición de gabinete que no reemplaza la mensura" };
}

/** L7: nota junto al frente cuando alguna parcela del poligono receptor es esquina o pasante (no se sugiere frente). */
export function notaFrente(M, e) {
  const FG = M?.t?.frente_geometrico;
  const smps = [e?.parcela?.smp, ...(e?.parcela?.englobe ?? [])].filter(Boolean);
  const P = smps.map((s) => M?.parcela?.(s)).find((x) => FG?.forma_sin_medir?.[x?.forma_frente]);
  return P ? `${FG.forma_sin_medir[P.forma_frente]}${smps.length > 1 ? ` (${P.smp})` : ""}: no se sugiere frente. ${FG.nota_forma_sin_medir}.` : null;
}

const fmtTxt = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

const estadoDe = (r, id) => r?.restricciones?.find((x) => x.id === id)?.estado;
const sinFrente = (r) => !(Number(r?.entradas?.parcela?.frente_m) > 0);

/** Receptora sin caso habilitado: distingue el dato que falta de lo que no cumple. */
export function rotuloSinCaso(r) {
  if (sinFrente(r)) return "Falta el frente";
  if (estadoDe(r, "linderos") === "indeterminado") return "Faltan los linderos";
  return estadoDe(r, "caso_admisible") === "indeterminado" ? "Caso a definir" : "Sin caso";
}

/** Altura sobre la UE para mostrar: nunca negativa. */
export function textoAlturaUE(caso) {
  const h = caso?.altura_sobre_ue_m;
  if (h === null || h === undefined) return null;
  return h > 0 ? `${h.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m` : "No queda envolvente";
}

/** Linea del desglose cuando no hay casos: "ninguno admite" solo si el frente y los linderos estan. */
export function lineaSinCasos(r) {
  const falta = rotuloSinCaso(r);
  return falta === "Sin caso" ? "Ningún caso admite este frente y contexto"
    : falta === "Caso a definir" ? r.restricciones.find((x) => x.id === "caso_admisible").detalle
    : `${falta}: no se sabe qué caso aplica`;
}

/** Resumen en texto para mandar junto con el enlace, con el aviso corto (vt: rotulo del veredicto). */
export function textoResultado(r, vt) {
  const hab = r.regimen === "parcela_receptora" ? r.envolvente.casos.find((c) => c.habilitado) : null;
  const cifra = r.regimen === "parcela_receptora"
    ? (hab ? `plano límite de ${hab.plano_limite_efectivo_m} m` : rotuloSinCaso(r) === "Sin caso" ? "sin caso receptor" : rotuloSinCaso(r).toLowerCase())
    : (r.resultado_m2 === null ? "sin m² de CCA" : `${fmtTxt(r.resultado_m2)} m² de CCA`);
  return `Parcela ${r.parcela?.smp ?? "sin SMP"}: ${cifra}. ${vt}. ${r.validacion.aviso?.corto ?? r.validacion.alcance}`;
}

// ---------------- entrada por recorrido (etapa 5.1, paso 2) ----------------
/** Que se abre al entrar: con un enlace (#p=… o datos) el calculo, como siempre; si no, el inicio. */
export function vistaInicial(enlace) {
  if (!enlace || !(enlace.smp || enlace.datos)) return "inicio";
  return VIAS_EMISORAS[enlace.via] ? "calculadora" : "recibir";
}

export const PUERTAS = ["genero", "recibir", "consulta"];

/** Vista, lado y regimen a los que lleva cada puerta del inicio. Devuelve null si la combinacion no existe.
 *  En "consulta", el segundo argumento es lo que se escribio en el buscador (SMP o direccion): el mapa abre con eso. */
export function destinoDePuerta(puerta, regimen) {
  if (puerta === "genero") return VIAS_EMISORAS[regimen] ? { vista: "calculadora", lado: "emisor", regimen } : null;
  if (puerta === "recibir" && regimen === "busco") return { vista: "candidatas", lado: "receptor", regimen: "rec" };
  if (puerta === "recibir") return { vista: "recibir", lado: "receptor", regimen: "rec" };
  if (puerta === "consulta") return { vista: "mapa", lado: null, regimen: null, foco: (typeof regimen === "string" && regimen.trim()) || null };
  return null;
}

// ---------------- preguntas minimas antes del veredicto (etapa 5.1, paso 3, L4) ----------------
// Grupos de restricciones indeterminadas que el formulario pregunta juntas (una pregunta, varias condiciones).
export const GRUPOS = [
  { t: "¿Es obra nueva y agota su capacidad?", ids: ["obra_nueva", "agotar_capacidad"] },
  { t: "¿En qué punto está el trámite de obra?", ids: ["registro_o_permiso", "sin_inicio_obra_previo"] },
  { t: "Superficies: 60 % vivienda, hasta 30 % comunes y 40 % otros usos", ids: ["min_vivienda_60", "max_comunes_30", "max_otros_usos_40"] },
  { t: "Situaciones poco frecuentes", ids: ["exclusiones", "convenio_urbanistico"] },
  { t: "Exclusiones de la parcela receptora", ids: ["excl_catalogado", "excl_aloja_emisor", "excl_doble_condicion", "excl_convenio_urbanistico"] },
];
/** La condicion tiene datos cargados y queda abierta por otra razon (los porcentajes cambian segun la base, por ejemplo). */
const conDatos = (x) => / %|no son válidas/.test(x.detalle ?? "");
export function agrupar(lista) {
  const out = [], usados = new Set();
  for (const x of lista) {
    if (usados.has(x)) continue;
    const g = GRUPOS.find((g) => g.ids.includes(x.id));
    const miembros = g ? lista.filter((y) => g.ids.includes(y.id)) : [];
    if (g && miembros.length > 1) {
      miembros.forEach((y) => usados.add(y));
      out.push({ id: g.t, ids: miembros.map((y) => y.id), estado: x.estado, regla: g.t, detalle: `${miembros.length} condiciones ${miembros.some(conDatos) ? "por definir" : "sin declarar"}`, _art: [...new Set(miembros.map((y) => y._art).filter(Boolean))].join(", ") });
    } else { usados.add(x); out.push(x); }
  }
  return out;
}

// Restricciones que quedan indeterminadas solo porque el usuario no declaro algo, con el campo que las responde.
// Quedan afuera las indeterminadas por otra causa (borde del Plano, catalogo, faltantes de norma) y las
// situaciones poco frecuentes, que el formulario pregunta aparte.
export const PREGUNTA_MINIMA = {
  obra_nueva: "campo-obra", agotar_capacidad: "campo-obra",
  registro_o_permiso: "campo-tramite", sin_inicio_obra_previo: "campo-tramite",
  min_vivienda_60: "campo-superficies", max_comunes_30: "campo-superficies", max_otros_usos_40: "campo-superficies",
  fachada_activa_pb: "campo-fachada",
  intervencion_total: "campo-intervencion",
  linderos: "campo-linderos",
};

/** Separa las indeterminadas por falta de una declaracion del usuario de las indeterminadas por otra causa.
 *  No cambia el estado: el motor sigue diciendo indeterminado. preguntas: una fila por pregunta del formulario. */
export function preguntasMinimas(r) {
  const ind = (r?.restricciones ?? []).filter((x) => x.estado === "indeterminado");
  const minimas = ind.filter((x) => PREGUNTA_MINIMA[x.id]);
  const preguntas = agrupar(minimas).map((g) => {
    const id = minimas.find((x) => x.id === g.id || GRUPOS.find((G) => G.t === g.id)?.ids.includes(x.id)).id;
    return { ...g, campo: PREGUNTA_MINIMA[id] };
  });
  return { minimas, preguntas, otras: ind.filter((x) => !PREGUNTA_MINIMA[x.id]) };
}

/** Lo que queda por definir, sin repetir: si faltan los linderos, el caso se define con esa misma respuesta. */
export function porDefinir(r) {
  const ind = (r?.restricciones ?? []).filter((x) => x.estado === "indeterminado");
  const caso = ind.find((x) => x.id === "caso_admisible" && /^Faltan los linderos/.test(x.detalle ?? ""));
  if (!caso || !ind.some((x) => x.id === "linderos")) return ind;
  return ind.filter((x) => x !== caso).map((x) => (x.id === "linderos" ? { ...x, _art: `${x._art}, ${caso._art}` } : x));
}

/** Veredicto mientras faltan respuestas del usuario. */
export const textoRespuestas = (n) => (n === 1 ? "Falta 1 respuesta" : `Faltan ${n} respuestas`);

/** Renglones de "Pedir los datos que faltan": cada pendiente con su detalle cuando dice que dato es. */
export function lineasPedido(r) {
  return agrupar(porDefinir(r))
    .map((x) => (x.detalle && !x.ids && x.detalle !== "Sin declarar" ? `${x.regla}: ${x.detalle}` : x.regla))
    .map(nombreVisible);
}

// Atribucion del parcelario (licencia declarada en el dataset Codigo Urbanistico de BA Data: CC-BY-2.5-AR).
export const ATRIBUCION_BA_DATA = 'Parcelario: <a href="https://data.buenosaires.gob.ar/dataset/codigo-urbanistico" target="_blank" rel="noopener">Buenos Aires Data</a> (GCBA), <a href="https://creativecommons.org/licenses/by/2.5/ar/" target="_blank" rel="noopener">CC BY 2.5 AR</a>';

// ---------------- APEV: datos de apoyo (L5, opcion B, 11/12/2026) ----------------
// La capacidad Entre Medianeras no se calcula: el Codigo da alturas, no cantidad de pisos, y la
// L.F.I. a veces la fija el Organismo Competente. Se muestran los datos que si estan en la norma
// y en el parcelario, y la superficie medida para la condicion de 600 m2.

/** Superficie de una parcela del parcelario (Feature de una tesela), en m2, por proyeccion local. */
export function superficieParcela(f) {
  const g = f?.geometry;
  if (!g) return null;
  const pols = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const [lon0, lat0] = pols[0][0][0];
  const { aLocal } = proyector(lon0, lat0);
  const total = pols.reduce((s, pol) => s + area(pol[0].slice(0, -1).map(aLocal)) - pol.slice(1).reduce((h, r) => h + area(r.slice(0, -1).map(aLocal)), 0), 0);
  return Math.round(total);
}

/** Sugerencia editable para la superficie de la parcela emisora APEV. */
export function sugerenciaSuperficie(m2, fecha) {
  if (!(m2 > 0)) return null;
  return { valor: m2, tipo: "medido", procedencia: `Medida sobre el parcelario CUR (${fecha ?? "sin fecha declarada"}), medición de gabinete que no reemplaza la mensura ni el título` };
}

// Alturas maximas de cada Unidad de Edificabilidad (CUR 6.2, sustituido por Ley 6.776). Solo para mostrar:
// el motor no las usa.
export const UNIDADES_EDIFICABILIDAD = [
  { altura_m: 38, nombre: "Corredor Alto (C.A.)", art: "CUR 6.2.1", retirados: true },
  { altura_m: 31.2, nombre: "Corredor Medio (C.M.)", art: "CUR 6.2.2", retirados: true },
  { altura_m: 22.8, nombre: "Unidad de Sustentabilidad de Altura Alta (U.S.A.A.)", art: "CUR 6.2.3", retirados: true },
  { altura_m: 17.2, nombre: "Unidad de Sustentabilidad de Altura Media (U.S.A.M.)", art: "CUR 6.2.4", retirados: true },
  { altura_m: 14.6, nombre: "Unidad de Sustentabilidad de Altura Baja 2 (U.S.A.B.2)", art: "CUR 6.2.5", retirados: false },
  { altura_m: 12, nombre: "Unidad de Sustentabilidad de Altura Baja 1 (U.S.A.B.1)", art: "CUR 6.2.6", retirados: false },
  { altura_m: 9, nombre: "Unidad de Sustentabilidad de Altura Baja 0 (U.S.A.B.0)", art: "CUR 6.2.7", retirados: false },
];

/** Unidad de Edificabilidad de la parcela segun el parcelario, o null si no tiene una de las siete. */
export function unidadEdificabilidad(P) {
  const u = UNIDADES_EDIFICABILIDAD.find((x) => x.altura_m === P?.uni_edif);
  if (!u) return null;
  return { ...u, plano_limite_m: u.retirados && P.plano_l_ue > u.altura_m ? P.plano_l_ue : null };
}

// ---------------- capitulos de la calculadora (etapa 5.2, paso 1) ----------------
// Cada formulario se parte en capitulos que se completan de a uno. Un capitulo junta campos (rutas dentro de
// la entrada; "x.*" cubre todas las claves de x) y dice cuales hacen falta para darlo por completo
// (requeridos: grupos en los que alcanza con uno). No cambia lo que llega al motor.
const CAP = (id, titulo, campos, requeridos = []) => ({ id, titulo, campos, requeridos });
export const CAPITULOS = {
  sur: [
    CAP("parcela", "Parcela", ["parcela.smp"], [["parcela.smp"]]),
    CAP("localizacion", "Localización", ["localizacion", "poligono"], [["localizacion", "poligono"]]),
    CAP("superficies", "Superficies sobre rasante", ["superficie_edificable_m2", "superficies.*"], [["superficies.*"]]),
    CAP("proyecto", "El proyecto", ["declaraciones.obra_nueva", "declaraciones.agota_capacidad", "declaraciones.registro_o_permiso", "declaraciones.inicio_obra_aprobado_previo", "declaraciones.fachada_activa_pb"],
      [["declaraciones.obra_nueva"], ["declaraciones.registro_o_permiso", "declaraciones.inicio_obra_aprobado_previo"]]),
    CAP("raras", "Situaciones poco frecuentes", ["declaraciones.zona_excluida", "declaraciones.convenio_urbanistico"], [["declaraciones.zona_excluida", "declaraciones.convenio_urbanistico"]]),
  ],
  cat: [
    CAP("parcela", "Parcela", ["parcela.smp"], [["parcela.smp"]]),
    CAP("inmueble", "Inmueble", ["parcela.superficie_parcela_m2", "supC_m2", "nivel_proteccion", "tipologia", "uso", "ubicacion", "particularidad", "fuentes.*", "en_microcentro"],
      [["supC_m2"], ["nivel_proteccion"], ["tipologia"], ["ubicacion"], ["particularidad"]]),
    CAP("intervencion", "Intervención", ["intervencion", "intervencion_total", "cautelar_ampliado.*", "emision_previa.*"], [["intervencion"], ["intervencion_total"]]),
    CAP("raras", "Situaciones poco frecuentes", ["convenio_urbanistico"], [["convenio_urbanistico"]]),
  ],
  apev: [
    CAP("parcela", "Parcela", ["parcela.smp", "poligono", "parcela.superficie_parcela_m2", "capacidad_constructiva_em_m2"],
      [["parcela.smp"], ["poligono"], ["parcela.superficie_parcela_m2"], ["capacidad_constructiva_em_m2"]]),
    CAP("condiciones", "Condiciones", ["es_estacionamiento_o_baldio", "cesion_en_condiciones", "solicitante_ejecuta_espacio_verde", "prioridad", "convenio_urbanistico"],
      [["es_estacionamiento_o_baldio"], ["cesion_en_condiciones"], ["convenio_urbanistico"]]),
  ],
  rec: [
    CAP("cca", "CCA a ubicar", ["cca_m2"]),
    CAP("parcela", "Parcela y englobe", ["parcela.smp", "parcela.englobe"], [["parcela.smp"]]),
    CAP("frente", "Frente y eje", ["parcela.frente_m", "contexto", "plano_limite_ue_m", "eje", "frente_sobre_eje", "plano_limite_consolidado_mas_alto_m"],
      [["parcela.frente_m"], ["contexto"], ["plano_limite_ue_m"], ["eje"]]),
    CAP("volumetria", "Volumetría", ["unidad_edificabilidad", "lado_lindero_em", "altura_lindero_em_m", "lindero_catalogado"], [["unidad_edificabilidad"]]),
    CAP("exclusiones", "Exclusiones", ["exclusiones.*"], [["exclusiones.tiene_catalogado"], ["exclusiones.aloja_emisor", "exclusiones.emite_y_recibe", "exclusiones.convenio_urbanistico"]]),
  ],
};

/** Capitulos de un regimen (sur, cat, apev, rec), en orden. */
export function capitulos(via) {
  return CAPITULOS[via] ?? [];
}

const cubre = (patron, ruta) => patron === ruta || (patron.endsWith(".*") && ruta.startsWith(patron.slice(0, -1)));

/** Capitulo donde se carga un campo (ruta dentro de la entrada), o null. */
export function capituloDeCampo(via, ruta) {
  return capitulos(via).find((c) => c.campos.some((p) => cubre(p, ruta)))?.id ?? null;
}

const ANCLA_CAPITULO = { "campo-obra": "proyecto", "campo-tramite": "proyecto", "campo-fachada": "proyecto", "campo-superficies": "superficies", "campo-intervencion": "intervencion", "campo-linderos": "frente" };
const RESTRICCION_CAPITULO = {
  sur: { adps_parcelario: "parcela", borde_reconstruido: "parcela", localizacion: "localizacion", superficies_sin_bucket: "superficies", superficies_invalidas: "superficies", proyectada_vs_edificable: "superficies", exclusiones: "raras", zona_vs_parcelario: "raras", convenio_urbanistico: "raras" },
  cat: { catalogado_indicio: "inmueble", supC: "inmueble", tope_supC: "inmueble", tope_parcela_grande: "inmueble", uso_por_tipologia: "inmueble", coeficientes: "inmueble",
    cautelar_ampliado: "intervencion", recupera_condicion: "intervencion", restriccion_ampliar: "intervencion", convenio_urbanistico: "raras" },
  apev: { poligono_apev: "parcela", sup_min_parcela: "parcela", capacidad_base: "parcela", objeto: "condiciones", condiciones_cesion: "condiciones", ejecucion_espacio_verde: "condiciones", prioridad: "condiciones", convenio_urbanistico: "condiciones" },
  rec: { borde_reconstruido: "parcela", frentista_eje: "frente", linderos: "frente", caso_admisible: "frente", altura_sobre_ue: "frente", ue_vs_parcelario: "frente", frente_vs_geometria: "frente", plano_limite_por_contexto: "frente", tope_manzana_B: "frente", eje_vs_plano: "frente", sobre_plano_limite: "frente",
    englobamiento_parcelas: "parcela", englobamiento_contiguo: "parcela", englobamiento_eje: "parcela", linderos_catalogados: "volumetria",
    excl_catalogado: "exclusiones", excl_aloja_emisor: "exclusiones", excl_doble_condicion: "exclusiones", excl_convenio_urbanistico: "exclusiones" },
};

/** Capitulo donde se resuelve una restriccion de la traza. Reusa PREGUNTA_MINIMA (ancla del campo) y completa
 *  con las que no son preguntas minimas. null: la restriccion no se resuelve cargando un dato (informativas). */
export function capituloDeRestriccion(via, id) {
  return RESTRICCION_CAPITULO[via]?.[id] ?? ANCLA_CAPITULO[PREGUNTA_MINIMA[id]] ?? null;
}

const valorDe = (e, ruta) => {
  if (!ruta.endsWith(".*")) return leer(e, ruta);
  const o = leer(e, ruta.slice(0, -2));
  return o && typeof o === "object" && Object.values(o).some((v) => v !== undefined) ? true : undefined;
};

/**
 * Estado de un capitulo: "completo", "falta" o "no_aplica".
 * Falta si queda un grupo de requeridos sin ningun valor en e, o si una restriccion del capitulo esta indeterminada.
 * No aplica si el capitulo no pide nada y todas sus restricciones quedaron en no_aplica.
 * e es lo que cargo el usuario: una sugerencia sin confirmar no completa el capitulo.
 */
export function estadoCapitulo(via, e, r, capId) {
  const cap = capitulos(via).find((c) => c.id === capId);
  if (!cap) return null;
  const propias = (r?.restricciones ?? []).filter((x) => capituloDeRestriccion(via, x.id) === capId);
  if (!cap.requeridos.length && propias.length && propias.every((x) => x.estado === "no_aplica")) return "no_aplica";
  const faltaDato = cap.requeridos.some((g) => g.every((ruta) => valorDe(e, ruta) === undefined));
  return faltaDato || propias.some((x) => x.estado === "indeterminado") ? "falta" : "completo";
}

// ---------------- cabecera: ficha corta, silueta y regimen (etapa 5.2, paso 2) ----------------
/** Los tres regimenes emisores, con la linea que los explica (la misma del inicio). */
export const EMISORES = [
  ["sur", "Obra nueva en el Sur", "Área de Desarrollo Prioritario Sur"],
  ["cat", "Inmueble catalogado", "Puesta en valor del bien completo"],
  ["apev", "Espacio verde", "Área de Promoción de Espacios Verdes"],
];

const fmtNum = (n) => n.toLocaleString("es-AR");
// Datos de la ficha: clave -> (P) => [rotulo, valor, origen]
const DATOS_FICHA = {
  adps: (P) => ["Área de Desarrollo Prioritario Sur", P.adps ? "Sí" : "No", "oficial"],
  poligono_emisor: (P) => ["Polígono emisor", nombreVisible(P.poligono_emisor) || "No", "estimado"],
  plano_l_ue: (P) => ["Plano límite de la UE", P.plano_l_ue ? `${fmtNum(P.plano_l_ue)} m` : "s/d", "oficial"],
  catalogado: (P) => ["Catalogado", P.catalogado > 0 ? "Sí" : "No", "indicio"],
  barrio: (P) => ["Barrio", `${P.barrio}, comuna ${P.comuna}`, "oficial"],
  microcentro: (P) => ["Polígono Microcentro", P.poligono_apev === "Microcentro" ? "Sí" : "No", "estimado"],
  poligono_apev: (P) => ["Polígono APEV", nombreVisible(P.poligono_apev) || "No", "estimado"],
  uni_edif: (P) => ["Unidad de Edificabilidad", unidadEdificabilidad(P)?.nombre ?? "s/d", "oficial"],
  eje: (P) => ["Eje receptor", nombreVisible(P.poligono_receptor ?? P.ejes.join(", ")) || "No", "estimado"],
  frente: (P) => [P.poligono_receptor ? "Frente a la calle (medido)" : "Frente al eje (medido)", P.frente_geom_m ? `${fmtNum(P.frente_geom_m)} m` : P.forma_frente === "pasante" ? "pasante, no se mide" : P.forma_frente === "varias" ? "esquina, no se mide" : "no medido", "medido"],
  distrito: (P) => ["Distrito", P.distrito ?? P.distrito_cpu ?? "s/d", "oficial"],
};
const FICHA_CORTA = {
  sur: ["adps", "poligono_emisor", "plano_l_ue"],
  cat: ["catalogado", "barrio", "microcentro"],
  apev: ["poligono_apev", "uni_edif", "barrio"],
  rec: ["eje", "frente", "plano_l_ue"],
};

/** Los tres datos de la ficha corta de cada regimen. */
export function camposFicha(via) {
  return FICHA_CORTA[via] ?? [];
}

/** Filas de la ficha de una parcela: las tres del regimen primero (corta) y el resto plegado. */
export function filasFicha(P, via) {
  const fila = (k) => { const [rotulo, valor, origen] = DATOS_FICHA[k](P); return { k, rotulo, valor, origen }; };
  const corta = camposFicha(via);
  return { corta: corta.map(fila), resto: Object.keys(DATOS_FICHA).filter((k) => !corta.includes(k)).map(fila) };
}

/**
 * Silueta de la parcela para la cabecera, en metros locales con el norte arriba.
 * f: Feature de la parcela (tesela). lineas: [[lon, lat], ...] de los ejes cercanos que corresponda dibujar.
 * Devuelve { viewBox, parcela, ejes } con los "d" de los path del SVG, o null.
 */
export function silueta(f, lineas = [], margen = 0.25) {
  const g = f?.geometry;
  if (!g) return null;
  const anillos = (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((p) => p[0]);
  const [lon0, lat0] = anillos[0][0];
  const { aLocal } = proyector(lon0, lat0);
  const loc = anillos.map((r) => r.map(aLocal).map(([x, y]) => [x, -y]));
  const xs = loc.flat().map((p) => p[0]), ys = loc.flat().map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const lado = Math.max(x1 - x0, y1 - y0), m = lado * margen;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, L = lado / 2 + m;
  const r1 = (n) => Math.round(n * 10) / 10;
  const d = (pts, cerrar) => pts.map(([x, y], i) => `${i ? "L" : "M"}${r1(x - cx + L)} ${r1(y - cy + L)}`).join("") + (cerrar ? "Z" : "");
  return {
    viewBox: `0 0 ${r1(2 * L)} ${r1(2 * L)}`,
    lado_m: Math.round(lado),
    parcela: loc.map((r) => d(r, true)).join(""),
    ejes: lineas.map((l) => d(l.map(aLocal).map(([x, y]) => [x, -y]), false)),
  };
}

/** Lineas de ejes del Plano 10.1 (visor.plano) a menos de maxM metros de la parcela: las que se dibujan en la silueta. */
export function ejesCercanos(plano, f, maxM = 60) {
  const g = f?.geometry;
  if (!g || !plano) return [];
  const anillo = (g.type === "Polygon" ? g.coordinates[0] : g.coordinates[0][0]);
  const [lon0, lat0] = anillo[0];
  const { aLocal } = proyector(lon0, lat0);
  const pts = anillo.map(aLocal);
  const lineas = plano.features.flatMap((x) => {
    const { capa } = x.properties, gg = x.geometry;
    if (capa === "poligonos_receptores") return gg.type === "Polygon" ? [gg.coordinates[0]] : gg.coordinates.map((p) => p[0]);
    if (capa !== "eje_receptor" && capa !== "calle_plano_limite_por_contexto") return [];
    return gg.type === "LineString" ? [gg.coordinates] : gg.coordinates;
  });
  return lineas.filter((l) => { const ll = l.map(aLocal); return pts.some((p) => distPuntoLinea(p, ll) <= maxM); });
}

// ---------------- navegacion entre capitulos (etapa 5.2, paso 3) ----------------
/** Capitulo que contiene el campo de una pregunta minima (ancla del formulario), o null. */
export function capituloDeAncla(ancla) {
  return ANCLA_CAPITULO[ancla] ?? null;
}

/** Capitulo con el que abre un regimen: el del enlace si existe ("resultado" vale en pantallas angostas), si no el primero. */
export function capituloInicial(via, c) {
  if (c === "resultado" || capitulos(via).some((x) => x.id === c)) return c;
  return capitulos(via)[0]?.id ?? null;
}

/** Primer capitulo en falta (para el enlace de pedido de datos), o null si no falta ninguno. */
export function primerCapituloEnFalta(via, e, r) {
  if (via === "rec") return pestanasResultado(r).pestanas.find((p) => p.k === "indeterminado").puntos[0]?.cap ?? null;
  return capitulos(via).find((c) => estadoCapitulo(via, e, r, c.id) === "falta")?.id ?? null;
}

/** Capitulo anterior y siguiente. En pantallas angostas el resultado es el ultimo capitulo. */
export function vecinos(via, actual, conResultado = false) {
  const ids = [...capitulos(via).map((c) => c.id), ...(conResultado ? ["resultado"] : [])];
  const i = ids.indexOf(actual);
  return { anterior: i > 0 ? ids[i - 1] : null, siguiente: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null };
}

// ---------------- "Recibir CCA": la receptora en una sola pagina ----------------
// Los capitulos de la receptora quedan como grupos de campos: dicen que campo resuelve cada restriccion y a donde
// llevan los enlaces guardados con c=cca, parcela, frente, volumetria o exclusiones.
const ANCLA_GRUPO = { cca: "campo-cca", parcela: "campo-smp", frente: "campo-frente", volumetria: "campo-categoria", exclusiones: "campo-exclusiones" };
const ANCLA_REC = { frentista_eje: "campo-frentista", eje_vs_plano: "campo-frentista", linderos: "campo-linderos", altura_sobre_ue: "campo-ue", ue_vs_parcelario: "campo-ue",
  tope_manzana_B: "campo-consolidado", linderos_catalogados: "campo-lindero-catalogado", englobamiento_parcelas: "campo-englobe", englobamiento_contiguo: "campo-englobe", englobamiento_eje: "campo-englobe" };
/** Campo de la pagina al que lleva un enlace con c=, o null. */
export const anclaDeGrupo = (c) => ANCLA_GRUPO[c] ?? null;
/** Campo de la pagina que resuelve una restriccion de la receptora. */
export function anclaReceptora(x) {
  const id = (x?.ids ?? [x?.id])[0];
  if (id === "frentista_eje" && /^Falta el eje/.test(x.detalle ?? "")) return "campo-eje";
  if (id === "caso_admisible") return /frente/.test(x.detalle ?? "") ? "campo-frente" : /eje|sin plano/.test(x.detalle ?? "") ? "campo-eje" : "campo-linderos";
  return ANCLA_REC[id] ?? anclaDeGrupo(capituloDeRestriccion("rec", id));
}

/** Tipo de linderos segun el caso del 10.1.4.1 que los describe: em, mixto, pl; "otro" si la norma no lo tipifica. */
export function tipoLinderos(M, contexto) {
  if (!contexto) return null;
  const K = M.p.receptoras.casos, n = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return n(contexto) === n(K["A.1"].contexto) ? "em" : n(contexto) === n(K.B.contexto) ? "mixto" : n(contexto) === n(K.C.contexto) ? "pl" : "otro";
}

// Exclusiones de la receptora (CUR 10.1 y 10.1.4), con el texto corto de su boton
export const EXCLUSIONES_REC = [["tiene_catalogado", "Bienes catalogados"], ["aloja_emisor", "Aloja un emisor"], ["emite_y_recibe", "Emite y recibe a la vez"], ["convenio_urbanistico", "Convenio urbanístico"]];
/** "Nada de esto": declara las cuatro en no. Tocarlo de nuevo las deja sin declarar. */
export function nadaDeEsto(ex) {
  const ya = EXCLUSIONES_REC.every(([k]) => ex?.[k] === false);
  return Object.fromEntries(EXCLUSIONES_REC.map(([k]) => [k, ya ? undefined : false]));
}
/** Marca o desmarca una exclusion. No declara nada sobre las otras. */
export const alternarExclusion = (ex, k) => ({ ...ex, [k]: ex?.[k] === true ? undefined : true });

/** Numero escrito a mano en es-AR: "27,6", "27.6", "2.760" (miles, solo si se pide). null si no es un numero o es negativo. */
export function leerNumero(texto, miles = false) {
  let t = String(texto ?? "").trim().replace(/\s/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (miles && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : null;
}

const PIDE = { "campo-linderos": "Qué hay a los lados", "campo-exclusiones": "Si tiene alguna exclusión", "campo-eje": "El eje receptor", "campo-consolidado": "El consolidado más alto de la manzana", "campo-frentista": "Si es frentista al eje" };
/**
 * Veredicto en una frase, con lo que falta. El estado es el del motor; aca solo se redacta.
 * Devuelve { clase: ok | ind | no | vacio, titulo, texto, falta: [{ t, campo }] }
 */
export function veredictoReceptora(r, cca) {
  if (!r || (!r.parcela?.smp && sinFrente(r))) return { clase: "vacio", titulo: "Elegí una parcela", texto: "Escribí el SMP o la dirección, o buscá una entre las candidatas.", falta: [] };
  const P = pestanasResultado(r).pestanas;
  const de = (k) => P.find((p) => p.k === k).puntos;
  const falta = de("indeterminado").map((x) => ({ campo: x.campo, t: x.id === "caso_admisible" && sinFrente(r) ? "El frente" : PIDE[x.campo] && x.id !== "caso_admisible" ? PIDE[x.campo] : nombreVisible(x.regla) }));
  const estado = r.validacion.estado;
  if (estado === "no_admisible") {
    const [x] = de("no_cumple");
    const porque = x ? nombreVisible(x.detalle && !x.id.startsWith("excl_") ? x.detalle : x.regla).replace(/\.$/, "") : "";
    return { clase: "no", titulo: "No puede recibir", texto: `No admisible. ${porque}${x?._art ? ` (${x._art})` : ""}.`, falta };
  }
  if (estado === "indeterminado") return { clase: "ind", titulo: falta.length ? textoRespuestas(falta.length) : "Indeterminado", texto: "Indeterminado hasta definir:", falta };
  const hab = r.envolvente.casos.filter((c) => c.habilitado);
  const art = r.restricciones.find((x) => x.id === "capacidad_por_factibilidad")?._art;
  const h = textoAlturaUE(hab[0]);
  return { clase: "ok", titulo: "Puede recibir, en principio", falta,
    texto: `Admisible, en forma preliminar. ${hab.map((c) => `Caso ${c.caso} (${c._art})`).join(" o ")}: plano límite ${hab[0].plano_limite_efectivo_m.toLocaleString("es-AR")} m${h ? `, ${h.replace(/,0 m$/, " m")} sobre la UE` : ""}. ${cca > 0 ? `Si entran tus ${fmt0(cca)} m² lo define` : "La capacidad la define"} la Factibilidad (${art}).` };
}

// ---------------- resultado mas corto (etapa 5.2, paso 4) ----------------
const VIA_DE_REGIMEN = { emisor_sur: "sur", emisor_catalogado: "cat", emisor_apev: "apev", parcela_receptora: "rec" };
export const viaDeRegimen = (regimen) => VIA_DE_REGIMEN[regimen] ?? null;

const PESTANAS = [["no_cumple", "No cumple"], ["indeterminado", "Falta definir"], ["aplicada", "Tope aplicado"]];

/**
 * Pestañas del resultado: No cumple, Falta definir y Tope aplicado, con sus puntos y el capitulo donde se
 * resuelve cada uno. En Falta definir van primero las preguntas del formulario (con su campo) y despues las
 * indeterminadas por otra causa. abierta: la primera pestaña con puntos, en ese orden.
 */
export function pestanasResultado(r) {
  const via = viaDeRegimen(r?.regimen);
  const x = r?.restricciones ?? [];
  const pm = preguntasMinimas({ restricciones: porDefinir(r) });
  const conCap = (p) => {
    const cap = capituloDeRestriccion(via, (p.ids ?? [p.id])[0]);
    return via === "rec" ? { ...p, cap, campo: p.campo ?? anclaReceptora(p) ?? undefined } : { ...p, cap };
  };
  const pestanas = PESTANAS.map(([k, t]) => {
    const puntos = k === "indeterminado"
      ? [...pm.preguntas, ...agrupar(pm.otras)].map(conCap)
      : x.filter((c) => c.estado === k).map(conCap);
    return { k, t, puntos };
  });
  return { pestanas, abierta: pestanas.find((p) => p.puntos.length)?.k ?? null, total: pestanas.reduce((n, p) => n + (p.k === "aplicada" ? 0 : p.puntos.length), 0) };
}

/** El aviso corto en dos partes: lo que queda siempre en el box y el resto, que "Más" muestra en el lugar.
 *  Corta en la conjuncion de la segunda oracion ("... norma vigente" / "y no reemplaza ..."). Si no encuentra
 *  donde cortar, el aviso queda entero. */
export function partirAviso(texto) {
  const t = texto ?? "";
  const i = t.indexOf(". ");
  const j = i < 0 ? -1 : t.indexOf(" y ", i + 2);
  if (j < 0) return { breve: t, resto: "" };
  return { breve: t.slice(0, j) + ".", resto: t.slice(j + 1) };
}

// ---------------- candidatas como franja y fichas (etapa 5.2, paso 5) ----------------
// Las cifras salen de destinosPorEje en vivo; candidatas.json (exportar_candidatas.py) solo trae las formas.

/** Texto para mostrar: los identificadores y listas de los datos van sin tildes (Av. Cordoba 1, Perimetro Libre)
 *  y asi se comparan y viajan en los enlaces. Aca se les pone la tilde, sin tocar el valor. */
const TILDES_NOMBRES = { Cordoba: "Córdoba", Constitucion: "Constitución", Olimpica: "Olímpica", Cristobal: "Cristóbal",
  Perimetro: "Perímetro", maquinas: "máquinas", modulos: "módulos", caracter: "carácter", minimo: "mínimo", simultanea: "simultánea",
  Conservacion: "Conservación", Restauracion: "Restauración", Rehabilitacion: "Rehabilitación", tecnologicas: "tecnológicas",
  Area: "Área", Proteccion: "Protección", Historica: "Histórica", jardin: "jardín", vestibulo: "vestíbulo", cajon: "cajón",
  Cesion: "Cesión", baldios: "baldíos", publico: "público", poligonos: "polígonos", Aprobacion: "Aprobación", Declaracion: "Declaración",
  Emision: "Emisión", Ejecucion: "Ejecución", prorroga: "prórroga" };
const RE_TILDES = new RegExp(`\\b(${Object.keys(TILDES_NOMBRES).join("|")})\\b`, "g");
export const nombreVisible = (s) => String(s ?? "").replace(RE_TILDES, (w) => TILDES_NOMBRES[w])
  .replace(/\besta (?=condicionad|asociad)/g, "está ").replace(/^Que (?=hecho|pasa|superficie)/, "Qué ");
/** Nombre corto de un eje para la barra: sin "Av." ni "Entorno". */
export const nombreCortoEje = (eje) => nombreVisible(eje).replace(/^(Av\.|Entorno)\s+/, "");

/** Candidatas por eje. El total cuenta parcelas distintas: una parcela en dos tramos figura en los dos ejes
 *  y suma una vez (repetidas dice cuales). Cada eje conserva su numero. */
export function barraCandidatas(destinos) {
  const segmentos = (destinos ?? []).map((d) => ({ eje: d.eje, corto: nombreCortoEje(d.eje), n: d.candidatas.length, rayado: d.candidatas.length === 0, tramo: d.tramo }));
  const todas = (destinos ?? []).flatMap((d) => d.candidatas.map((c) => c.smp));
  const distintas = new Set(todas);
  return { total: distintas.size, repetidas: [...distintas].filter((s) => todas.indexOf(s) !== todas.lastIndexOf(s)), segmentos };
}

/** Eje que se abre primero: el de mas candidatas. */
export const ejeInicial = (destinos) => [...(destinos ?? [])].sort((a, b) => b.candidatas.length - a.candidatas.length)[0]?.eje ?? null;

/** Mensaje de un eje sin candidatas (en lugar de la fila de fichas), o null si tiene. */
export function mensajeEje(d) {
  if (!d || d.candidatas.length) return null;
  if (d.cuenta.sin_medir === d.cuenta.total) return "Ninguna frentista tiene el frente medido. Elegí una por SMP y cargá el frente a mano.";
  return "Ninguna frentista tiene frente y altura disponible suficientes con su lote solo. Probá englobar linderas.";
}

/** Frentistas que quedan afuera por no tener frente medido (en el poligono: esquinas y pasantes, L7). */
export function notaSinMedir(d) {
  const n = d?.cuenta?.sin_medir ?? 0;
  if (!n || !d.candidatas.length) return null;
  const que = d.casos?.length && d.eje?.startsWith("Entorno") ? "en esquina o pasantes, donde el Código no dice qué frente cuenta" : "con forma que no se puede medir";
  return `${n} ${n === 1 ? "frentista" : "frentistas"} ${que}, no ${n === 1 ? "entra" : "entran"} en la lista. Elegilas por SMP y cargá el frente a mano.`;
}

/** Caja [x0, y0, x1, y1] de un trazo SVG de M/L/Z con coordenadas absolutas. */
export function cajaTrazo(d) {
  const n = String(d ?? "").match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < n.length; i += 2) b = [Math.min(b[0], n[i]), Math.min(b[1], n[i + 1]), Math.max(b[2], n[i]), Math.max(b[3], n[i + 1])];
  return b;
}

/** viewBox cuadrado de la ficha: la parcela centrada con aire para ver sus linderas y el eje. */
export function recorteFicha(d, aire = 1.6, minimo = 40) {
  const [x0, y0, x1, y1] = cajaTrazo(d);
  if (!Number.isFinite(x0)) return null;
  const lado = Math.max(x1 - x0, y1 - y0, minimo / aire) * aire;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return [cx - lado / 2, cy - lado / 2, lado, lado].map((v) => Math.round(v * 10) / 10).join(" ");
}

/**
 * Alzados de las candidatas de un eje, todos a la misma escala: ancho por el frente, altura de la UE abajo y lo
 * que podria sumar arriba. En centesimas del ancho disponible (k por metro), ordenados como estan sobre el eje.
 *   g: el eje en candidatas.json. Cada alzado: { c, x: centro en planta, medio: centro en el alzado, celda, ancho, ue, suma }
 *   ue null: sin dato de la UE; suma lleva entonces el plano limite entero, para el contorno punteado.
 */
export function alzados(d, g, { kMax = 0.44, aireMin = 5 } = {}) {
  if (!d?.candidatas.length || !g) return null;
  const cs = d.candidatas.map((c) => { const b = cajaTrazo(g.parcelas[c.smp]); return { c, x: ((b[0] + b[2]) / 2 / g.w) * 100 }; }).sort((a, b) => a.x - b.x);
  const frentes = cs.reduce((s, { c }) => s + c.frente_geom_m, 0);
  const k = Math.min(kMax, 100 / (frentes + cs.length * aireMin));
  const aire = (100 - frentes * k) / cs.length;
  let x0 = 0;
  const lista = cs.map(({ c, x }) => {
    const ancho = c.frente_geom_m * k, celda = ancho + aire, medio = x0 + celda / 2;
    x0 += celda;
    const sinUE = c.altura_sobre_ue_m === null;
    return { c, x, medio, celda, ancho, ue: sinUE ? null : c.plano_l_ue * k, suma: (sinUE ? c.plano_limite_m : c.altura_sobre_ue_m) * k };
  });
  return { k, alto: d.plano_limite_max_m * k, lista };
}

// ---------------- panel del mapa (etapa 5.2, paso 5 bis) ----------------
// Una sola leyenda para el Plano 10.1 y el parcelario. Cada categoria dice en que capas aparece:
// si la capa esta apagada, la categoria no se muestra. Color y forma de la muestra son los del mapa
// (las capas se ajustan con simplificarCapa para que coincidan).
export const CATEGORIAS_MAPA = [
  { id: "receptora", t: "Receptora: polígono o parcela frentista candidata", color: COLOR.oliva, forma: "plano", capas: ["plano", "parcelario"] },
  { id: "eje", t: "Eje receptor", color: COLOR.oliva, forma: "linea", capas: ["plano"] },
  { id: "emisor", t: "Polígono emisor, ADP Sur", color: COLOR.pizarra, forma: "plano", capas: ["plano", "parcelario"] },
  { id: "apev", t: "Área de Promoción de Espacios Verdes", color: COLOR.terracota, forma: "plano-claro", capas: ["plano", "parcelario"] },
  { id: "borde", t: "Borde dudoso: no se estima", color: COLOR.terracota, forma: "plano", capas: ["plano", "parcelario"] },
  { id: "adps", t: "Área de Desarrollo Prioritario Sur", color: COLOR.terracota, forma: "trazo", capas: ["plano"] },
  { id: "adps_fuera", t: "ADP Sur, fuera de polígono emisor", color: COLOR.arena4, forma: "plano", capas: ["parcelario"] },
  { id: "catalogado", t: "Catalogada según el parcelario (indicio)", color: COLOR.carbon, forma: "plano", capas: ["parcelario"] },
  { id: "fuera", t: "Sin régimen CCA en el Plano reconstruido", color: COLOR.arena2, forma: "plano", capas: ["parcelario"] },
];
// Categoria del parcelario (teselas.js, categoriaParcela) -> categoria de la leyenda
const CAT_LEYENDA = { receptora: "receptora", emisor: "emisor", apev: "apev", borde: "borde", adps: "adps_fuera", catalogado: "catalogado", fuera: "fuera" };
export const categoriaLeyenda = (cat) => CATEGORIAS_MAPA.find((c) => c.id === CAT_LEYENDA[cat]) ?? null;

/** Leyenda unica: las categorias de las capas prendidas, sin repetir categoria ni muestra (color y forma). */
export function leyendaUnica(capas) {
  return CATEGORIAS_MAPA.filter((c) => c.capas.some((k) => capas?.[k]));
}

/** Ajuste de estilo de una capa del Plano 10.1 o del parcelario: relleno plano, un solo grosor de borde,
 *  y el APEV del parcelario mas claro que el borde dudoso (antes compartian color). */
export const BORDE_MAPA_PX = 1.2;
export function simplificarCapa(c) {
  const paint = { ...c.paint };
  if (c.type === "fill" && c.source === "plano") paint["fill-opacity"] = 0.25;
  if (c.type === "line" && c.source === "plano") {
    const eje = /ejes|contexto/.test(c.id);
    paint["line-width"] = eje ? 4 : BORDE_MAPA_PX;
  }
  if (c.id === "r-parcelas-l") paint["line-width"] = BORDE_MAPA_PX * 0.6;
  if (c.id === "pc-fill") {
    const sel = ["boolean", ["feature-state", "sel"], false];
    paint["fill-opacity"] = ["case", sel, 0.9, ["match", ["get", "cat"], "fuera", 0.25, "adps", 0.45, "apev", 0.3, "borde", 0.85, 0.6]];
  }
  return { ...c, paint };
}

/** Ficha de la parcela en el mapa: eje, poligono, plano limite y frente a la vista; el resto plegado.
 *  SMP, barrio y lectura del Plano van en la franja de arriba. */
export function filasFichaMapa(P) {
  if (!P) return { corta: [], resto: [] };
  const corta = [
    (P.poligono_receptor || P.ejes.length) && "eje",
    P.poligono_emisor && "poligono_emisor",
    P.poligono_apev && "poligono_apev",
    "plano_l_ue",
    P.frente_geom_m && "frente",
  ].filter(Boolean);
  const fila = (k) => { const [rotulo, valor, origen] = DATOS_FICHA[k](P); return { k, rotulo, valor, origen }; };
  return { corta: corta.map(fila), resto: Object.keys(DATOS_FICHA).filter((k) => !corta.includes(k) && k !== "barrio").map(fila) };
}

/** Rotulos del Plano a zoom bajo: un nombre por eje o poligono, en el punto medio del eje o el centro del poligono. */
export function rotulosPlano(plano) {
  const tipos = { eje_receptor: "eje", poligonos_receptores: "receptor", poligonos_emisores_adps: "emisor", poligonos_apev: "apev" };
  const porId = new Map();
  for (const f of plano?.features ?? []) {
    const tipo = tipos[f.properties.capa];
    if (!tipo) continue;
    const g = f.geometry;
    const lineas = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
    const larga = lineas.reduce((a, b) => (b.length > a.length ? b : a));
    const punto = tipo === "eje" ? larga[Math.floor(larga.length / 2)]
      : [larga.reduce((s, p) => s + p[0], 0) / larga.length, larga.reduce((s, p) => s + p[1], 0) / larga.length];
    const id = f.properties.id;
    const previo = porId.get(id);
    if (!previo || larga.length > previo.n) porId.set(id, { id, t: nombreVisible(id).replace(/^Av\.\s+/, ""), tipo, punto, n: larga.length });
  }
  return [...porId.values()].map(({ n, ...r }) => r);
}
