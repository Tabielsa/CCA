// Verifica que las dependencias entre capas vayan en una sola direccion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const raiz = fileURLToPath(new URL("../../", import.meta.url));
// capa -> capas que puede importar
const PERMITIDO = {
  "2_parametros": [],
  "3_territorio": [],
  "5_calculo": [],
  "7_visualizacion": [],
  "4_reglas": ["2_parametros", "5_calculo"],
  "8_registro": ["2_parametros", "4_reglas", "5_calculo", "motor"],
  motor: ["2_parametros", "3_territorio", "4_reglas", "5_calculo", "8_registro"],
};

test("dependencias entre capas en una sola direccion", () => {
  const violaciones = [];
  for (const [capa, ok] of Object.entries(PERMITIDO)) {
    for (const f of readdirSync(join(raiz, capa)).filter((x) => x.endsWith(".js"))) {
      const src = readFileSync(join(raiz, capa, f), "utf8");
      for (const [, ruta] of src.matchAll(/from\s+["']\.\.\/([^/"']+)\//g)) {
        if (!ok.includes(ruta)) violaciones.push(`${capa}/${f} importa ${ruta}`);
      }
    }
  }
  assert.deepEqual(violaciones, []);
});

test("ninguna capa de logica importa interfaz ni visualizacion", () => {
  for (const capa of Object.keys(PERMITIDO).filter((c) => c !== "7_visualizacion")) {
    for (const f of readdirSync(join(raiz, capa)).filter((x) => x.endsWith(".js"))) {
      assert.doesNotMatch(readFileSync(join(raiz, capa, f), "utf8"), /6_interfaz|7_visualizacion/, `${capa}/${f}`);
    }
  }
});
