// Carga desde disco con huella sha256 (solo Node). En navegador: fetch + prepararModelo.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { prepararModelo } from "../2_parametros/modelo.js";
import { indiceParcelas, conIndice } from "../3_territorio/indice.js";

const raiz = (rel) => fileURLToPath(new URL("../" + rel, import.meta.url));
export const RUTAS = { params: raiz("2_parametros/params.json"), territorio: raiz("3_territorio/territorio.json"), parcelas: raiz("3_territorio/parcelas_cca.csv"), parcelario: raiz("3_territorio/parcelario.json") };

const leer = (ruta) => {
  const texto = readFileSync(ruta, "utf8");
  return { json: JSON.parse(texto), sha256: createHash("sha256").update(texto).digest("hex") };
};

export function cargarModelo(rutas = RUTAS) {
  const a = leer(rutas.params);
  const b = leer(rutas.territorio);
  const M = prepararModelo(a.json, b.json, { params: a.sha256, territorio: b.sha256 });
  if (rutas.parcelas && existsSync(rutas.parcelas)) {
    const texto = readFileSync(rutas.parcelas, "utf8");
    const meta = rutas.parcelario && existsSync(rutas.parcelario) ? JSON.parse(readFileSync(rutas.parcelario, "utf8")) : null;
    conIndice(M, indiceParcelas(texto), createHash("sha256").update(texto).digest("hex"), meta);
  }
  return M;
}
