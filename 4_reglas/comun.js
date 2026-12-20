// Capa 4: motor de reglas. Estados que devuelve toda regla.
export const R = {
  CUMPLE: "cumple",
  NO_CUMPLE: "no_cumple",
  INDETERMINADO: "indeterminado", // falta un dato o la norma es ambigua
  NO_APLICA: "no_aplica",
  INFORMATIVA: "informativa", // consecuencia o condicion que el motor no evalua
  APLICADA: "aplicada", // tope que modifico el resultado
};

/** Declaracion booleana del usuario -> estado. `invertida`: true significa incumplimiento. */
export const decl = (v, invertida = false) =>
  v === undefined || v === null ? R.INDETERMINADO : (v === true) !== invertida ? R.CUMPLE : R.NO_CUMPLE;

export const pct = (x) => (x === null ? "s/d" : nf(x * 100, 1) + " %");
/** Numero para mostrar, con coma decimal (es-AR). */
export const nf = (x, dec = 2) => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? String(x) : Number(x).toLocaleString("es-AR", { maximumFractionDigits: dec }));
