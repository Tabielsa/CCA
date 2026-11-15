// Reglas comunes a emisores y receptoras (CUR 10.1).
import { R, decl } from "./comun.js";

export function reglaConvenio(M, t, convenio) {
  const g = M.regla(M.p.generales.reglas, "convenio_urbanistico");
  t.restriccion({ id: "convenio_urbanistico", regla: g.regla, estado: decl(convenio, true), detalle: convenio === undefined ? "Sin declarar" : null, art: g._art });
}
