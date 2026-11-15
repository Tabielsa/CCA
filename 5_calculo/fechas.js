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
export const anio = (fechaISO) => aFecha(fechaISO).getUTCFullYear();

export function vencimiento(id, descripcion, desde, meses) {
  return { id, descripcion, formula: "fecha + meses", operacion: `${desde} + ${meses} meses`, resultado: sumarMeses(desde, meses) };
}
