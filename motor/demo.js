// Imprime una salida completa. Uso: node motor/demo.js [sur|cat|apev|rec|cert|conc|val]
import { cargarModelo } from "./node.js";
import { calcularEmisorSur, calcularEmisorCatalogado, calcularEmisorApev, evaluarReceptora, evaluarCertificado, conciliar, valuar } from "./index.js";

const M = cargarModelo();
const sur = calcularEmisorSur(M, {
  parcela: { smp: "SUR-001" }, poligono: "Constitucion",
  superficies: { unidades_vivienda: 2900, balcones: 400, comunes_vivienda: 400, amenities_y_otros: 300 },
  declaraciones: { obra_nueva: true, agota_capacidad: true, registro_o_permiso: true, inicio_obra_aprobado_previo: false, fachada_activa_pb: true, zona_excluida: false, convenio_urbanistico: false },
});
const cat = calcularEmisorCatalogado(M, {
  parcela: { smp: "CAT-001", superficie_parcela_m2: 900 }, supC_m2: 1800, nivel_proteccion: "Integral", uso: "residencial", tipologia: "Petit Hotel",
  intervencion: 2, ubicacion: "Área de Protección Histórica", particularidad: "con_particularidad", intervencion_total: true, convenio_urbanistico: false,
});
const apev = calcularEmisorApev(M, { parcela: { smp: "AP-1", superficie_parcela_m2: 800 }, poligono: "Balvanera", capacidad_constructiva_em_m2: 4000, solicitante_ejecuta_espacio_verde: true, es_estacionamiento_o_baldio: true, cesion_en_condiciones: true, convenio_urbanistico: false });
const rec = evaluarReceptora(M, {
  parcela: { smp: "REC-001", frente_m: 28 }, eje: "Av. Acoyte", contexto: "Flanqueada por dos edificios Entre Medianeras consolidados",
  frente_sobre_eje: true, plano_limite_ue_m: 22.8, exclusiones: { tiene_catalogado: false, aloja_emisor: false, emite_y_recibe: false, convenio_urbanistico: false },
});
const cert = evaluarCertificado(M, {
  id: "C-1", via: "ADPS", m2: sur.resultado_m2, emisor: { smp: "SUR-001" }, fecha_notificacion: "2026-01-15", titular_inicial: "Emisora SA",
  inicio_obra: [{ obra: "emisora", hito: "declaracion_inicio_obra", fecha: "2025-03-01", organismo: "DGFyCO" }],
});
const conc = conciliar(M, cert, [{ ...rec, factibilidad: { estado: "aprobada" } }]);
const val = valuar(M, cert);

const salidas = { sur, cat, apev, rec, cert, conc, val };
const k = process.argv[2];
console.log(JSON.stringify(k ? salidas[k] : salidas, null, 2));
