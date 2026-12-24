// Capa 5: motor matematico. Funciones puras: reciben numeros, devuelven
// operaciones { id, descripcion, formula, operacion, resultado }. No conocen
// normas ni estados; la capa de fachada les adjunta el articulo.

const op = (id, descripcion, formula, operacion, resultado) => ({ id, descripcion, formula, operacion, resultado });

/** Suma superficies por categoria de uso segun buckets. */
export function superficiesPorCategoria(buckets, sup) {
  const cat = {};
  let proyectada = 0;
  const invalidas = [];
  for (const b of buckets) {
    const m2 = Number(sup[b.id] ?? 0);
    if (!(m2 >= 0)) { invalidas.push(b); continue; }   // negativa o no numerica: no se suma, la fachada lo informa
    if (b.computa) {
      proyectada += m2;
      cat[b.categoria_uso] = (cat[b.categoria_uso] ?? 0) + m2;
    }
  }
  const desconocidos = Object.keys(sup).filter((k) => !buckets.some((b) => b.id === k));
  return { porCategoria: cat, proyectada, desconocidos, invalidas };
}

export function ccaSur({ viv, otros, kViv, kOtros, factor }) {
  const base = viv * kViv + otros * kOtros;
  return [
    op("cca_sin_factor", "CCA antes del factor de polígono", "SupViv * kViv + SupOtros * kOtros", `${viv} * ${kViv} + ${otros} * ${kOtros}`, base),
    op("cca_generada", "CCA generada", "(SupViv * kViv + SupOtros * kOtros) * factor", `${base} * ${factor}`, base * factor),
  ];
}

/** Lectura alternativa: el excedente de comunes sobre el tope no computa. */
export function ccaSurSinExcesoComunes({ viv, otros, kViv, kOtros, factor, comunes, baseTope, tope }) {
  const exceso = Math.max(0, comunes - tope * baseTope);
  return op("cca_si_exceso_comunes_no_computa", "CCA si el excedente de comunes no computa", "((SupViv - max(0, comunes - tope*base)) * kViv + SupOtros * kOtros) * factor",
    `((${viv} - ${exceso}) * ${kViv} + ${otros} * ${kOtros}) * ${factor}`, ((viv - exceso) * kViv + otros * kOtros) * factor);
}

export const ratio = (num, den) => (den > 0 ? num / den : null);

export function ccapec({ supC, indProt, ubi, par }) {
  return op("ccapec_bruta", "CCAPEC antes de topes", "SupC * IndProt * Ubi * Par", `${supC} * ${indProt} * ${ubi} * ${par}`, supC * indProt * ubi * par);
}

export function tope(id, descripcion, valor, limite) {
  return op(id, descripcion, "min(valor, tope)", `min(${valor}, ${limite})`, Math.min(valor, limite));
}

export function ccaApev({ capacidadEM, factor }) {
  return op("cca_apev", "CCA generada APEV", "CapacidadConstructiva_EM_UE * factor", `${capacidadEM} * ${factor}`, capacidadEM * factor);
}

export function alturaSobreUE(caso, plEje, plUE) {
  return op(`altura_sobre_ue.${caso}`, `Altura de envolvente CCA sobre el plano límite de la UE, caso ${caso}`, "PL_eje - PL_UE", `${plEje} - ${plUE}`, plEje - plUE);
}

export function plCasoB(plEje, plManzana) {
  return op("plano_limite_B_topeado", "Plano límite caso B topeado por el consolidado más alto de la manzana", "min(PL_eje, PL_consolidado_mas_alto)", `min(${plEje}, ${plManzana})`, Math.min(plEje, plManzana));
}
