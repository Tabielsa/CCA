// Completa las entradas con el indice parcelario (capa 3) cuando hay SMP.
//
// 1. La pertenencia territorial que sale del Plano 10.1 reconstruido es una
//    ESTIMACION. La determina el tramite del Organismo Competente
//    (params.generales.determinacion_territorial).
// 2. Parcela en un borde dudoso de la reconstruccion (regla B) -> indeterminado, y no se completa
//    la pertenencia desde el indice.
// 3. Lo declarado por el usuario prevalece; si contradice el indice, indeterminado.
import { R, nf } from "../4_reglas/comun.js";
import { FUENTE_INDICE, fechaParcelario } from "../3_territorio/indice.js";
import { casosPorFrente } from "../4_reglas/receptora.js";

const ORIGEN = "Plano 10.1 reconstruido (3_territorio/parcelas_cca.csv)";
const oficial = (M) => `Parcelario CUR oficial (BA Data, ${fechaParcelario(M.parcelario)})`;
const INDICIO = "Parcelario CUR, campo catalogado (indicio)";

/** Prefijos de borde relevantes para cada regimen. */
const bordesRelevantes = (regimen, e, P) => {
  const b = P.bordes;
  switch (regimen) {
    case "emisor_sur":
      return b.filter((x) => x.startsWith("poligonos_emisores_adps:"));   // ADPS: campo oficial, sin borde
    case "parcela_receptora":
      return b.filter((x) => x.startsWith("eje:") || x.startsWith("poligonos_receptores:") || x.startsWith("calle_por_contexto:"))
        .filter((x) => !e.eje || x.endsWith(":" + e.eje) || x.startsWith("calle_por_contexto:"));
    case "emisor_catalogado":
      return b.filter((x) => x === "poligonos_apev:Microcentro");
    case "emisor_apev":
      return b.filter((x) => x.startsWith("poligonos_apev:"));
    default:
      return [];
  }
};

export function completarDesdeParcelario(M, regimen, entrada, t) {
  const e = structuredClone(entrada);
  const DT = M.p.generales.determinacion_territorial;
  const det = regimen === "parcela_receptora" ? DT.receptora : DT.emisor;
  const tram = M.tramite(det.tramite);
  const territorial = { estado: "declarada", fuente: null, bordes: [], determina: { tramite: tram.nombre, regla: det.regla, _art: det._art } };
  if (!M.parcela || !e.parcela?.smp) return { e, territorial };

  let P = M.parcela(e.parcela.smp);
  territorial.fuente = FUENTE_INDICE;
  // L2 Englobamiento: varias parcelas evaluadas como una sola receptora
  if (P && regimen === "parcela_receptora" && e.parcela.englobe?.length) {
    P = agregarEnglobe(M, P, e, t);
  }
  const fecha = fechaParcelario(M.parcelario);
  if (!P) {
    territorial.estado = "estimada_fuera";
    t.faltante(`SMP ${e.parcela.smp} sin atributos CCA en el índice`, `Estimación: fuera de todo polígono, eje y franja de borde del Plano 10.1 reconstruido, SMP inexistente o parcela posterior al parcelario (${fecha})`, ORIGEN);
    // L9: el indice trae todas las catalogadas del parcelario, asi que no figurar es un indicio de no catalogada
    if (regimen === "emisor_catalogado" && M.parcelario?.indice_incluye_catalogados) {
      t.restriccion({ id: "catalogado_indicio", regla: "El inmueble está en el Catálogo de Inmuebles Protegidos (CUR 10.1.3.2)",
        estado: e.nivel_proteccion ? R.INFORMATIVA : R.INDETERMINADO,
        detalle: `El SMP no figura entre las parcelas catalogadas del parcelario CUR (${fecha}): no lo registra como catalogado, el SMP no existe o la parcela es posterior. Si no está en el Catálogo vigente, no puede emitir por esta vía. Verificar en el Catálogo`,
        art: INDICIO });
    }
    return { e, territorial };
  }
  // Identidad de la parcela: que figure en el parcelario no prueba que exista asi hoy
  t.supuesto(`La parcela ${P.smp} se toma como existe en el parcelario CUR (${fecha}). Subdivisiones y englobamientos posteriores no están: verificar con el certificado de información catastral.`);

  // Regla de borde: antes de completar nada
  const bordes = bordesRelevantes(regimen, e, P);
  territorial.bordes = bordes;
  if (bordes.length) {
    territorial.estado = "indeterminada_por_borde";
    t.restriccion({ id: "borde_reconstruido", regla: "Parcela en un borde dudoso del Plano 10.1 reconstruido: la pertenencia no se estima. " + (M.t._meta.regla_borde ?? ""),
      estado: R.INDETERMINADO, detalle: `Bordes: ${bordes.join(", ")}. Determina: ${tram.nombre}`, art: det._art });
  } else {
    territorial.estado = "estimada";
  }
  const permitirPertenencia = !bordes.length;

  const usados = [];
  const tomar = (campo, valor, set, origen = ORIGEN) => { set(valor); usados.push(campo); t.param(`parcelario.${campo}`, valor, origen); };
  const contraste = (id, regla, declarado, indice) =>
    t.restriccion({ id, regla, estado: R.INDETERMINADO, detalle: `Declarado: ${declarado}. Estimación del índice: ${indice ?? "sin dato"}`, art: ORIGEN });

  if (regimen === "emisor_sur") {
    if (permitirPertenencia) {
      if (P.poligono_emisor) {
        if (e.poligono === undefined && e.localizacion !== "manzana_parcela_unica") tomar("poligono_emisor", P.poligono_emisor, (v) => (e.poligono = v));
        else if (e.poligono && e.poligono !== P.poligono_emisor) contraste("poligono_vs_plano", "El polígono declarado coincide con la estimación del Plano 10.1", e.poligono, P.poligono_emisor);
      } else if (e.poligono) {
        contraste("poligono_vs_plano", "El polígono declarado coincide con la estimación del Plano 10.1", e.poligono, "fuera de polígonos emisores");
      }
    }
    if (e.localizacion === "manzana_parcela_unica") {
      // el campo adps es del parcelario oficial: no es reconstruccion
      t.restriccion({ id: "adps_parcelario", regla: "La parcela está dentro del ADPS", estado: P.adps ? R.CUMPLE : R.NO_CUMPLE, detalle: "Campo adps del parcelario CUR (BA Data)", art: "CUR 7.2.13.1" });
    }
    const d = (e.declaraciones ??= {});
    if (P.distrito) {
      const z = /^AE 26$/.test(P.distrito) ? "pasajes_ae26" : /^EE/.test(P.distrito) ? "equipamientos_especiales" : /^UF/.test(P.distrito) ? "urbanizaciones_futuras" : null;
      if (z && d.zona_excluida === undefined) tomar("zona_excluida", z, (v) => (d.zona_excluida = v), oficial(M));   // distrito del parcelario oficial
      else if (z && d.zona_excluida === false) {
        // lo declarado no se borra: la contradiccion con el distrito oficial deja el resultado indeterminado
        const EX = M.p.emisor_sur.exclusiones;
        t.restriccion({ id: "zona_vs_parcelario", regla: "Lo declarado sobre las exclusiones coincide con el distrito del parcelario oficial", estado: R.INDETERMINADO,
          detalle: `Declarado: ninguna exclusión. Distrito del parcelario: ${P.distrito}, que corresponde a ${EX.lista.find((x) => x.id === z).texto}. Fuente: ${oficial(M)}`, art: EX._art });
      }
    }
  } else if (regimen === "parcela_receptora") {
    if (permitirPertenencia) {
      if (e.eje === undefined) {
        const cand = P.poligono_receptor ? [P.poligono_receptor] : P.ejes;
        if (cand.length === 1) tomar("eje", cand[0], (v) => (e.eje = v));
        else if (cand.length > 1) t.supuesto("La parcela es frentista a más de un eje: " + cand.join(", ") + ". Indicar cuál.");
      }
      if (e.frente_sobre_eje === undefined && e.eje) {
        tomar("frente_sobre_eje", P.ejes.includes(e.eje) || P.poligono_receptor === e.eje, (v) => (e.frente_sobre_eje = v));
      } else if (e.frente_sobre_eje === true && e.eje && !(P.ejes.includes(e.eje) || P.poligono_receptor === e.eje)) {
        contraste("eje_vs_plano", "El frente declarado coincide con la estimación del Plano 10.1", `frentista a ${e.eje}`, P.ejes.join(", ") || "sin eje");
      }
      if (e.calle_por_contexto === undefined && P.calle_por_contexto) tomar("calle_por_contexto", P.calle_por_contexto, (v) => (e.calle_por_contexto = v));
    }
    // Aviso: frente declarado vs frente medido sobre el parcelario (no cambia el calculo)
    const FG = M.t.frente_geometrico;
    const fd = Number(e.parcela?.frente_m);
    if (FG && fd > 0) {
      if (P.frente_geom_m) {
        const dif = Math.abs(fd - P.frente_geom_m);
        if (dif > FG.tolerancia_m) {
          const cas = (f) => casosPorFrente(M, f, e.contexto).map((c) => c.id).join(" o ") || "ninguno";
          const cDecl = cas(fd), cGeo = cas(P.frente_geom_m);
          t.restriccion({ id: "frente_vs_geometria", regla: `El frente declarado coincide con el medido sobre el parcelario (tolerancia ${nf(FG.tolerancia_m)} m)`,
            estado: cDecl !== cGeo ? R.INDETERMINADO : R.INFORMATIVA,   // cambio de caso -> indeterminado (decision 13/11/2026)
            detalle: `Aviso: declarado ${nf(fd)} m, medido ${nf(P.frente_geom_m)} m.${e.contexto ? ` Caso con el frente declarado: ${cDecl}; con el medido: ${cGeo}.` : ""}${cDecl !== cGeo ? " El caso cambia: verificar con la mensura." : ""}`,
            art: "Medición de gabinete sobre el parcelario CUR (3_territorio/parcelas_cca.csv)" });
          t.supuesto(`El cálculo usa el frente declarado (${nf(fd)} m). El medido sobre el parcelario es ${nf(P.frente_geom_m)} m. ${FG.naturaleza}.`);
        }
      } else if (FG.forma_sin_medir?.[P.forma_frente]) {
        // L7: en el poligono receptor, esquinas y pasantes no se miden porque el Codigo no dice que frente cuenta
        t.faltante("Frente medido sobre el parcelario", `${FG.forma_sin_medir[P.forma_frente]}. ${FG.nota_forma_sin_medir}`, "CUR 10.1.4.1 y 10.1.4.2");
      } else {
        t.faltante("Frente medido sobre el parcelario", "No se pudo verificar el frente declarado: forma de parcela no medible con el método", null);
      }
    }
    // datos del parcelario oficial (no dependen de la reconstruccion)
    if (e.plano_limite_ue_m === undefined && P.plano_l_ue > 0) tomar("plano_limite_ue_m", P.plano_l_ue, (v) => (e.plano_limite_ue_m = v), oficial(M));
    else if (P.plano_l_ue > 0 && Number(e.plano_limite_ue_m) !== P.plano_l_ue) {
      t.restriccion({ id: "ue_vs_parcelario", regla: "El plano límite de la UE declarado coincide con el del parcelario oficial", estado: R.INFORMATIVA,
        detalle: `Plano límite de la UE declarado: ${nf(e.plano_limite_ue_m)} m. El parcelario dice ${nf(P.plano_l_ue)} m. El cálculo usa el declarado`, art: oficial(M) });
    }
    const ex = (e.exclusiones ??= {});
    if (ex.tiene_catalogado === undefined && P.catalogado !== null) {
      tomar("catalogado", P.catalogado > 0, (v) => (ex.tiene_catalogado = v), INDICIO);
      t.supuesto(`Condición de catalogado tomada del parcelario CUR (${fechaParcelario(M.parcelario)}); puede no reflejar los cambios del Catálogo de las Leyes 6.920, 6.921, 6.922 y 6.985. Verificar en el Catálogo vigente.`);
    }
  } else if (regimen === "emisor_catalogado") {
    if (permitirPertenencia && e.en_microcentro === undefined) tomar("en_microcentro", P.poligono_apev === "Microcentro", (v) => (e.en_microcentro = v));
    if (P.catalogado === 0) {
      // indicio, no fuente: si el usuario declaro un nivel, solo se informa; si no, queda indeterminado con la razon
      t.restriccion({ id: "catalogado_indicio", regla: "El inmueble está en el Catálogo de Inmuebles Protegidos (CUR 10.1.3.2)",
        estado: e.nivel_proteccion ? R.INFORMATIVA : R.INDETERMINADO,
        detalle: `El parcelario CUR (${fechaParcelario(M.parcelario)}) no lo registra como catalogado. Si no está en el Catálogo vigente, no puede emitir por esta vía. Verificar en el Catálogo`,
        art: INDICIO });
    }
  } else if (regimen === "emisor_apev") {
    if (permitirPertenencia && e.poligono === undefined && P.poligono_apev) tomar("poligono_apev", P.poligono_apev, (v) => (e.poligono = v));
  }

  if (usados.length) t.supuesto(`Tomado del índice parcelario: ${usados.join(", ")}. La pertenencia territorial es una estimación; la determina ${tram.nombre} (${det._art}).`);
  territorial.campos_estimados = usados;
  return { e, territorial };
}

// ---------------------------------------------------------------------------
// L2 Englobamiento (validado el 15/11/2026): el conjunto se evalua como una sola
// parcela receptora. Frente medido = suma de los frentes medidos; eje = el comun a
// todas; bordes y catalogado = de cualquiera. La contiguidad la verifica la capa 3
// con geometria (e.parcela.englobe_contiguo) y el motor solo la informa.
function agregarEnglobe(M, P0, e, t) {
  const smps = [e.parcela.smp, ...e.parcela.englobe];
  const Ps = smps.map((s) => M.parcela(s));
  const faltan = smps.filter((s, i) => !Ps[i]);
  const ORIGEN_E = "Englobamiento: supuesto del usuario sobre el parcelario CUR";
  t.supuesto(`Se evalúan ${smps.length} parcelas (${smps.join(", ")}) como una sola receptora. Que se puedan unificar es un supuesto del usuario.`);
  if (faltan.length) {
    t.faltante(`Parcelas del englobamiento sin atributos CCA: ${faltan.join(", ")}`, "No se suman al conjunto", ORIGEN_E);
    t.restriccion({ id: "englobamiento_parcelas", regla: "Todas las parcelas del conjunto figuran en el índice", estado: R.INDETERMINADO, detalle: faltan.join(", "), art: ORIGEN_E });
  }
  const validas = Ps.filter(Boolean);
  const c = e.parcela.englobe_contiguo;
  t.restriccion({ id: "englobamiento_contiguo", regla: "Las parcelas del conjunto son linderas entre sí", estado: c === true ? R.CUMPLE : c === false ? R.NO_CUMPLE : R.INDETERMINADO,
    detalle: c === undefined ? "Sin verificar con la geometría del parcelario" : c ? "Verificado sobre el parcelario CUR" : "Hay parcelas que no lindan con el resto", art: ORIGEN_E });
  // eje comun
  const ejesDe = (P) => (P.poligono_receptor ? [P.poligono_receptor] : P.ejes);
  const comunes = validas.map(ejesDe).reduce((a, b) => a.filter((x) => b.includes(x)));
  if (!comunes.length) t.restriccion({ id: "englobamiento_eje", regla: "Todas las parcelas del conjunto dan frente al mismo eje", estado: R.INDETERMINADO, detalle: validas.map((P) => `${P.smp}: ${ejesDe(P).join(", ") || "sin eje"}`).join("; "), art: ORIGEN_E });
  // frente medido: suma, solo si todas estan medidas
  const medidos = validas.map((P) => P.frente_geom_m);
  const frente = medidos.every((f) => f > 0) ? Math.round(medidos.reduce((a, b) => a + b, 0) * 100) / 100 : null;
  if (frente === null) t.faltante("Frente medido de alguna parcela del conjunto", "No se suma el frente medido", ORIGEN_E);
  t.intermedio("englobamiento.frente_medido_m", frente);
  // plano limite de la UE: tiene que coincidir
  const ues = [...new Set(validas.map((P) => P.plano_l_ue).filter((x) => x > 0))];
  if (ues.length > 1) {
    t.faltante(`Plano límite de la UE distinto entre parcelas del conjunto: ${ues.map((x) => nf(x)).join(", ")} m`, "No se completa desde el índice: declararlo", ORIGEN_E);
  }
  return {
    ...P0,
    smp: smps.join("+"),
    ejes: P0.poligono_receptor ? P0.ejes : comunes,
    poligono_receptor: P0.poligono_receptor && comunes.includes(P0.poligono_receptor) ? P0.poligono_receptor : null,
    frente_geom_m: frente,
    plano_l_ue: ues.length === 1 ? ues[0] : null,
    bordes: [...new Set(validas.flatMap((P) => P.bordes))],
    catalogado: validas.some((P) => P.catalogado > 0) ? 1 : 0,
    calle_por_contexto: validas.every((P) => P.calle_por_contexto === P0.calle_por_contexto) ? P0.calle_por_contexto : null,
  };
}
