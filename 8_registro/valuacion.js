// Capa 8: valuacion. NO hay precio de referencia publico del m2 de CCA.
// Este modulo arma los insumos y solo multiplica si el usuario declara un
// supuesto de precio; nunca lo presenta como dato de mercado.

export const AVISO_MERCADO =
  "No existe una referencia publica de precio del m2 de CCA que pueda presentarse como valor de mercado confirmado. Todo valor es una estimacion con los supuestos a la vista.";

export function valuar(M, cert, supuestos = {}) {
  const precio = Number(supuestos.precio_m2);
  const tienePrecio = Number.isFinite(precio) && precio > 0;
  return {
    tipo: "valuacion",
    es_estimacion: true,
    precio_referencia_publica: null,
    advertencia: AVISO_MERCADO,
    insumos: {
      m2: cert.resultado_m2,
      via: cert.via,
      estado: cert.estado_administrativo,
      fecha_notificacion: cert.vigencia?.notificacion ?? null,
      vencimiento: cert.vigencia?.vencimiento ?? null,
      dias_restantes: cert.vigencia?.dias_restantes ?? null,
      transferibilidad: cert.transferibilidad?.estado ?? null,
      canales_demanda: M.p.generales.aprovechamiento.map((a) => ({ id: a.id, _art: a._art })),
    },
    supuestos_usuario: supuestos,
    estimacion: tienePrecio && cert.resultado_m2
      ? { valor: Math.round(cert.resultado_m2 * precio), naturaleza: "estimacion_con_supuesto_del_usuario", no_es: "valor de mercado", operacion: `${cert.resultado_m2} m2 * ${precio} (precio supuesto por el usuario)`, moneda: supuestos.moneda ?? null, fecha_notificacion: cert.vigencia?.notificacion ?? null, vencimiento: cert.vigencia?.vencimiento ?? null }
      : null,
    faltantes: [
      "Precio de referencia del m2 de CCA (no existe: es el hueco que cubre el producto)",
      "Tabla de Valores de Incidencia del Suelo",
      "Criterio de descuento por plazo restante o riesgo de no aplicacion: sin norma; si se usa, es supuesto de modelo",
    ],
    version_parametros: M.version,
  };
}
