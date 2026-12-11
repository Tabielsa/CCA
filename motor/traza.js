// Contrato de salida comun a todo calculo y evaluacion.
// parcela, regimen, entradas, parametros, operaciones, intermedios, restricciones,
// resultado_m2, normas, fecha_calculo, version_parametros, interpretaciones,
// supuestos, faltantes, validacion.
import { R } from "../4_reglas/comun.js";

// Aviso de alcance (variante 1, institucional). El corto va pegado a la cifra; el largo en el desglose y en Metodo.
// Las fechas de las normas estan escritas aca porque params.json las tiene como frase y no como campo:
// motor/test/motor.test.js comprueba que _meta.normas siga diciendo lo mismo, para que no se desactualicen sin aviso.
export const ALCANCE =
  "Cálculo orientativo de gabinete. Requiere verificación contra la norma vigente y no reemplaza la Evaluación, la Consulta de Capacidad Emisora ni la Factibilidad.";

/** Texto largo del aviso, con la version de parametros y la fecha del parcelario del modelo cargado. */
export function avisoLargo(M) {
  const version = M?.version?.params?.version ?? "sin versión declarada";
  const fecha = M?.version?.parcelas?.fecha ?? "sin fecha declarada";
  return "Este resultado es orientativo. Se calculó con el Código Urbanístico (Ley 6.099) en su texto consolidado al 31/12/2024, " +
    "junto con el Decreto 129/25 y la Resolución 98/SECGDU/26 " +
    `(parámetros versión ${version}). Según las fichas del Sistema de Información Normativa, las leyes que modificaron el Código ` +
    "después de esa fecha no tocan el Título 10.1, pero las Leyes 6.920, 6.921, 6.922 y 6.985 cambiaron el Catálogo de Inmuebles " +
    `Protegidos: si el inmueble es catalogado, verificá su situación en el Catálogo vigente. La parcela sale del parcelario CUR (${fecha}) y la pertenencia al Plano 10.1 es una reconstrucción, ` +
    "no la geometría oficial. Verificá cada parámetro contra la norma vigente en el Sistema de Información Normativa antes de usarlo. " +
    "La admisibilidad, la pertenencia territorial y la cifra las determina el Organismo Competente. " +
    "El cálculo no fue revisado por un profesional y no es un valor de mercado.";
}

export const aviso = (M) => ({ corto: ALCANCE, largo: avisoLargo(M) });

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
        // alcance se conserva (igual al corto) para no romper enlaces ni trazas ya descargadas.
        validacion: { estado, motivo: nc.length ? nc : ind, alcance: ALCANCE, aviso: aviso(M) },
      };
    },
  };
  return t;
}
