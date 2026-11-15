// Verificacion completa del proyecto: motor, validacion manual, invariantes, bordes,
// arquitectura y flujo de la calculadora. Sale con codigo 1 si algun chequeo falla.
// Uso: node verificar.mjs
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const archivos = readdirSync(new URL("./motor/test/", import.meta.url)).filter((f) => f.endsWith(".test.js")).map((f) => `motor/test/${f}`);
const r = spawnSync(process.execPath, ["--test", "--test-reporter=spec", ...archivos], { cwd: new URL(".", import.meta.url), encoding: "utf8" });
const salida = (r.stdout ?? "") + (r.stderr ?? "");
const fallas = salida.split("\n").filter((l) => /^\s*✖/.test(l));
const resumen = salida.split("\n").filter((l) => /^ℹ (tests|pass|fail)/.test(l));
console.log(resumen.join("\n"));
if (r.status !== 0) {
  console.log("\nFALLAN:\n" + [...new Set(fallas)].join("\n"));
  process.exit(1);
}
console.log("Verificacion en verde.");
