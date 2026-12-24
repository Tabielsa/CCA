// Capa 5: aritmetica de plazos. Meses fecha a fecha (UTC), con ajuste al ultimo dia del mes.

const aFecha = (iso) => new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso);
export const iso = (d) => d.toISOString().slice(0, 10);

export function sumarMeses(fechaISO, meses) {
  const d = aFecha(fechaISO);
  const dia = d.getUTCDate();
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, 1));
  const ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(dia, ultimo));
  return iso(r);
}

export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000);
/** true si es una fecha real en formato AAAA-MM-DD (con hora o sin ella). 2010-02-30 o 10/05/2010 no lo son. */
export function esFecha(x) {
  if (typeof x !== "string" || !/^[12]\d{3}-\d{2}-\d{2}(T.*)?$/.test(x)) return false;
  const d = new Date(x.slice(0, 10) + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && iso(d) === x.slice(0, 10);
}

export const anio = (fechaISO) => aFecha(fechaISO).getUTCFullYear();

export function vencimiento(id, descripcion, desde, meses) {
  return { id, descripcion, formula: "fecha + meses", operacion: `${desde} + ${meses} meses`, resultado: sumarMeses(desde, meses) };
}
