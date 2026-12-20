// Capa 3: indice parcelario CCA (salida de construccion/plano_10_1.py).
// Sin dependencias: recibe el texto de parcelas_cca.csv y devuelve un Map por SMP.

export const FUENTE_INDICE =
  "3_territorio/parcelas_cca.csv: Plano 10.1 construido desde el texto del CUR, el callejero y el parcelario CUR de BA Data. No es la geometria oficial";

/** Normaliza un SMP: mayusculas, separador "-", seccion y manzana con 3 digitos (mas letra), parcela con 3 digitos (mas letra).
 *  Devuelve null si el formato no se reconoce. */
export function normalizarSMP(s) {
  const p = String(s ?? "").trim().toUpperCase().split(/[\s\-\/.]+/).filter(Boolean);
  if (p.length !== 3) return null;
  const pad = (x) => { const m = /^(\d{1,3})([A-Z]{0,2})$/.exec(x); return m ? m[1].padStart(3, "0") + m[2] : null; };
  const q = p.map(pad);
  return q.every(Boolean) ? q.join("-") : null;
}

/** Fecha visible del parcelario: "archivo del 13/05/2025", o la fecha de corte si la fuente la declara. */
export function fechaParcelario(meta) {
  const f = (iso) => iso.split("-").reverse().join("/");
  if (!meta) return "sin fecha declarada";
  return meta.fecha_corte ? `corte al ${f(meta.fecha_corte)}` : `archivo del ${f(meta.fecha_archivo)}, sin fecha de corte declarada`;
}

/** Conecta el indice al modelo: M.parcela(smp). Sirve en Node y en navegador.
 *  meta: 3_territorio/parcelario.json (procedencia y fecha), que viaja en la traza. */
export function conIndice(M, indice, sha256 = null, meta = null) {
  M.parcelas = indice;
  M.parcela = (smp) => { const k = normalizarSMP(smp); return k ? indice.get(k) ?? null : null; };
  M.normalizarSMP = normalizarSMP;
  M.parcelario = meta;
  M.version.parcelas = { filas: indice.size, sha256, fuente: meta?.fuente ?? null, fecha: fechaParcelario(meta), fecha_archivo: meta?.fecha_archivo ?? null, fecha_corte: meta?.fecha_corte ?? null };
  return M;
}

const num = (x) => (x === "" || x === undefined ? null : Number(x));

export function indiceParcelas(csv) {
  const filas = csv.trim().split(/\r?\n/);
  const cab = filas.shift().split(",");
  const m = new Map();
  for (const f of filas) {
    const v = f.split(",");
    const r = Object.fromEntries(cab.map((k, i) => [k, v[i] ?? ""]));
    m.set(normalizarSMP(r.smp) ?? r.smp.toUpperCase(), {
      smp: r.smp,
      adps: r.adps === "1",
      poligono_emisor: r.poligono_emisor || null,
      poligono_apev: r.poligono_apev || null,
      poligono_receptor: r.poligono_receptor || null,
      ejes: r.ejes_frentista ? r.ejes_frentista.split("|") : [],
      calle_por_contexto: r.calle_por_contexto || null,
      catalogado: num(r.catalogado),
      plano_l_ue: num(r.plano_l_ue),
      uni_edif: num(r.uni_edif_1),
      fot_em: num(r.fot_em_1),
      distrito: r.dist_1_esp || null,
      distrito_cpu: r.dist_cpu_1 || null,
      barrio: r.barrio,
      comuna: r.comuna,
      bordes: r.bordes ? r.bordes.split("|") : [],
      frente_geom_m: num(r.frente_geom_m) > 0 ? num(r.frente_geom_m) : null,
      forma_frente: r.forma_frente || null,   // solo poligono receptor: un_frente, pasante, varias (frente_poligono.py)
    });
  }
  return m;
}
