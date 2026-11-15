// Contrato de salida comun a todo calculo y evaluacion.
// parcela, regimen, entradas, parametros, operaciones, intermedios, restricciones,
// resultado_m2, normas, fecha_calculo, version_parametros, interpretaciones,
// supuestos, faltantes, validacion.
import { R } from "../4_reglas/comun.js";

export const ALCANCE =
  "Estimación de gabinete. No reemplaza la Evaluación, la Consulta de Capacidad Emisora ni la Factibilidad ante el Organismo Competente.";

const red = (x) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : x);

export function nuevaTraza({ M, regimen, parcela, entradas, fecha }) {
  const c = {
    parcela: { ...(parcela ?? {}) }, regimen, entradas: structuredClone(entradas ?? {}),
    parametros: [], operaciones: [], intermedios: {}, restricciones: [],
    interpretaciones: [], supuestos: [], faltantes: [], normas: new Set(), extra: {},
  };
  if (!c.parcela.smp) c.faltantes.push({ dato: "Identificacion de parcela (SMP)", efecto: "El calculo no queda vinculado a una parcela del registro", _art: null });

  const t = {
    fecha: fecha ? new Date(fecha) : new Date(),
    param(clave, valor, art) { c.parametros.push({ clave, valor, _art: art }); if (art) c.normas.add(art); return valor; },
    /** Registra una operacion devuelta por la capa de calculo. */
    op(o, art) {
      const r = { ...o, resultado: red(o.resultado), _art: art };
      c.operaciones.push(r);
      if (o.id) c.intermedios[o.id] = r.resultado;
      if (art) c.normas.add(art);
      return o.resultado;
    },
    intermedio(id, v) { c.intermedios[id] = red(v); return v; },
    restriccion({ id, regla, estado, detalle = null, art = null }) {
      c.restricciones.push({ id, regla, estado, detalle, _art: art });
      if (art) c.normas.add(art);
    },
    interpretacion(I) {
      if (!c.interpretaciones.some((x) => x.id === I.id)) c.interpretaciones.push(I);
      if (I._art) c.normas.add(I._art);
      return I.adoptada;
    },
    supuesto(s) { if (!c.supuestos.includes(s)) c.supuestos.push(s); },
    faltante(dato, efecto = null, art = null) { if (!c.faltantes.some((f) => f.dato === dato)) c.faltantes.push({ dato, efecto, _art: art }); },
    norma(art) { if (art) c.normas.add(art); },
    adjuntar(k, v) { c.extra[k] = v; },
    estados: () => c.restricciones.map((r) => r.estado),
    cerrar(resultadoM2, extra = {}) {
      const nc = c.restricciones.filter((r) => r.estado === R.NO_CUMPLE).map((r) => r.id);
      const ind = c.restricciones.filter((r) => r.estado === R.INDETERMINADO).map((r) => r.id);
      const estado = nc.length ? "no_admisible" : ind.length ? "indeterminado" : "admisible_preliminar";
      return {
        parcela: c.parcela, regimen: c.regimen, entradas: c.entradas,
        parametros: c.parametros, operaciones: c.operaciones, intermedios: c.intermedios,
        restricciones: c.restricciones,
        // Emisor no admisible: no genera CCA. La cifra queda solo como referencia (decision SUR-04, 13/11/2026).
        resultado_m2: resultadoM2 === null || (estado === "no_admisible" && regimen.startsWith("emisor_")) ? null : red(resultadoM2),
        ...(estado === "no_admisible" && regimen.startsWith("emisor_") && resultadoM2 !== null
          ? { cca_si_fuera_admisible_m2: red(resultadoM2), resultado_m2_nota: "No admisible: no genera CCA. La cifra de referencia muestra cuanto generaria si cumpliera las condiciones." }
          : {}),
        ...c.extra,
        ...extra,
        normas: [...c.normas],
        fecha_calculo: t.fecha.toISOString(),
        version_parametros: M.version,
        interpretaciones: c.interpretaciones,
        supuestos: c.supuestos,
        faltantes: c.faltantes,
        validacion: { estado, motivo: nc.length ? nc : ind, alcance: ALCANCE },
      };
    },
  };
  return t;
}
