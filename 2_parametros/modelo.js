// Capa 2: base de parametros. Valida params.json y territorio.json y expone accesos.
// Sin dependencias de Node: corre en navegador.

export class ErrorParams extends Error {}

/** Compara nombres sin tildes, mayusculas ni espacios dobles. */
export const norm = (s) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const claves = (o) => Object.keys(o ?? {}).filter((k) => !k.startsWith("_"));

/**
 * @param {object} p  params.json parseado
 * @param {object} t  territorio.json parseado
 * @param {{params?:string, territorio?:string}} hashes  sha256 de cada archivo
 */
export function prepararModelo(p, t, hashes = {}) {
  if (!p?._meta || !t?._meta) throw new ErrorParams("Falta params.json o territorio.json");

  // Regla del proyecto: nunca un cuadro IndProt anterior a la fe de erratas (30/01/2025).
  const fe = p._meta.normas?.FE_ERRATAS_6776 ?? "";
  if (!fe.includes("30/01/2025") || !/post fe de erratas/i.test(p.emisor_catalogado?.ind_prot?._vigencia ?? "")) {
    throw new ErrorParams("El cuadro IndProt no declara ser posterior a la fe de erratas 6776/LCBA/24 (BO 30/01/2025).");
  }

  // Coherencia entre capas: cada eje con plano limite tiene su tramo en territorio, y viceversa.
  const ejesP = claves(p.receptoras.plano_limite_m);
  const ejesT = claves(t.ejes_receptores);
  const difEjes = [...ejesP.filter((k) => !ejesT.includes(k)), ...ejesT.filter((k) => !ejesP.includes(k))];
  if (difEjes.length) throw new ErrorParams("Ejes sin correspondencia entre params y territorio: " + difEjes.join(", "));

  const polT = t.poligonos_emisores_adps.lista.map((x) => x.id);
  const factores = claves(p.emisor_sur.factor_poligono).filter((k) => k !== "default");
  const huerfanos = factores.filter((k) => !polT.includes(k));
  if (huerfanos.length) throw new ErrorParams("factor_poligono sin poligono en territorio: " + huerfanos.join(", "));

  for (const [id, I] of Object.entries(p.interpretaciones)) {
    if (id.startsWith("_")) continue;
    if (!(I.adoptada in I.opciones)) throw new ErrorParams(`Interpretacion ${id}: la opcion adoptada "${I.adoptada}" no esta entre sus opciones`);
  }

  const buscar = (lista, nombre) => lista.find((x) => norm(x.id) === norm(nombre));

  return {
    p,
    t,
    version: {
      params: { version: p._meta.version, extraido: p._meta.extraido, cotejado: p._meta.cotejado, sha256: hashes.params ?? null },
      territorio: { version: t._meta.version, sha256: hashes.territorio ?? null },
    },
    /** Interpretacion vigente, lista para mostrar en la salida. */
    interp(id) {
      const I = p.interpretaciones[id];
      if (!I) throw new ErrorParams(`Interpretacion "${id}" inexistente`);
      return { id, pregunta: I.pregunta, adoptada: I.adoptada, descripcion: I.opciones[I.adoptada], fundamento: I.fundamento ?? null, estado: I.estado, _art: I._art };
    },
    poligonoEmisor: (nombre) => buscar(t.poligonos_emisores_adps.lista, nombre),
    poligonoApev: (nombre) => buscar(t.poligonos_apev.lista, nombre),
    eje: (nombre) => ejesP.find((k) => norm(k) === norm(nombre)),
    tramite: (id) => p.ciclo_del_certificado.tramites.find((x) => x.id === id),
    regla: (lista, id) => lista.find((x) => x.id === id),
  };
}

/** Opciones para la interfaz, sin reescribir nombres. */
export function opciones(M) {
  const { p, t } = M;
  const ip = p.emisor_catalogado.ind_prot;
  return {
    poligonosEmisores: t.poligonos_emisores_adps.lista.map((x) => x.id),
    poligonosApev: t.poligonos_apev.lista.map((x) => x.id),
    exclusionesSur: p.emisor_sur.exclusiones.lista,
    nivelesProteccion: claves(ip).filter((k) => !["_ejes", "_orden_intervencion"].includes(k)),
    usosCatalogado: ["residencial", "no_residencial"],
    tipologiasCatalogado: { residencial: p.emisor_catalogado.uso.residencial, no_residencial: p.emisor_catalogado.uso.no_residencial },
    intervenciones: ip._orden_intervencion,
    ubicaciones: claves(p.emisor_catalogado.ubi),
    particularidades: claves(p.emisor_catalogado.par),
    ejesReceptores: claves(p.receptoras.plano_limite_m).map((k) => ({ id: k, tramo: t.ejes_receptores[k].tramo })),
    contextosReceptora: [...new Set(Object.values(p.receptoras.casos).map((c) => c.contexto))],
    callesPorContexto: t.calles_plano_limite_por_contexto.lista,
    tramites: p.ciclo_del_certificado.tramites.map((x) => ({ id: x.id, nombre: x.nombre })),
  };
}
