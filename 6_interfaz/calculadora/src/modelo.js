// Carga del modelo en el navegador: los mismos archivos que usa el motor en Node,
// con la misma huella sha256 del texto, para que la version del calculo coincida.
import paramsTexto from "@proyecto/2_parametros/params.json?raw";
import territorioTexto from "@proyecto/3_territorio/territorio.json?raw";
import urlParcelas from "@proyecto/3_territorio/parcelas_cca.csv?url";
import parcelario from "@proyecto/3_territorio/parcelario.json";
import { prepararModelo } from "@proyecto/motor/index.js";
import { indiceParcelas, conIndice } from "@proyecto/3_territorio/indice.js";

async function sha256(texto) {
  // crypto.subtle solo existe en contexto seguro (https o localhost). Por http en la red local no esta:
  // se carga igual y la huella queda sin calcular, a la vista en "Metodo y fuentes".
  if (!globalThis.crypto?.subtle) return null;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

import urlPlano from "@proyecto/3_territorio/visor/plano_10_1.geojson?url";
import urlReceptoras from "@proyecto/3_territorio/visor/receptoras.geojson?url";

/** Geometria liviana del visor (capa 3, exportada por construccion/exportar_visor.py). */
export async function cargarVisor() {
  const [plano, receptoras] = await Promise.all([fetch(urlPlano).then((r) => r.json()), fetch(urlReceptoras).then((r) => r.json())]);
  receptoras.features.forEach((f, i) => (f.id = i));
  const porSmp = new Map(receptoras.features.map((f) => [f.properties.smp.toUpperCase(), f]));
  return { plano, receptoras, porSmp };
}

export async function cargarModelo() {
  const M = prepararModelo(JSON.parse(paramsTexto), JSON.parse(territorioTexto), {
    params: await sha256(paramsTexto),
    territorio: await sha256(territorioTexto),
  });
  const csv = await fetch(urlParcelas).then((r) => r.text());
  conIndice(M, indiceParcelas(csv), await sha256(csv), parcelario);
  return M;
}
