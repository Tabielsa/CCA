// Capa 7: frente de una parcela receptora entre sus linderos, a escala, a partir de la salida de evaluarReceptora.
// A escala van la parcela (frente, plano limite de la UE) y lo que podria sumar hasta el plano limite del caso, con
// las separaciones laterales que la norma fija con numeros. De los linderos solo se sabe el tipo: se dibujan como
// esquema, salvo la altura del Entre Medianeras del caso B cuando esta declarada. No calcula nada nuevo.
const ANCHO = 600, SUELO = 590, ALTO_MAX = 440, FRENTE_MAX = 380, K_MAX = 8.4;
const num = (x) => (Number(x) > 0 ? Number(x) : null);
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * @param r        salida de evaluarReceptora
 * @param o.tipo   "em" (dos Entre Medianeras), "mixto" (caso B), "pl" (dos Perimetro Libre) o null si no se declaro
 * @param o.ue     altura de la UE que uso el motor cuando la tomo del parcelario (no figura en r.entradas)
 * @param o.tope   plano limite a mostrar cuando el contexto declarado no habilita ninguno (el mayor posible), o null
 * @param o.casos, o.separaciones   params.receptoras.casos y .separacion_ejes_medianeros
 * Devuelve cajas { x, y, w, h } en un cuadro de 600 x 660 con el suelo en y = 590, o null si falta el frente.
 */
export function frenteReceptora(r, { tipo = null, ue: ueParcelario = null, tope = null, casos, separaciones } = {}) {
  const e = r?.entradas ?? {};
  const frente = num(e.parcela?.frente_m), ue = num(e.plano_limite_ue_m) ?? num(ueParcelario);
  if (!frente) return null;
  const hab = (r.envolvente?.casos ?? []).find((c) => c.habilitado) ?? null;
  const pl = hab?.plano_limite_efectivo_m ?? tope;
  const altoEM = tipo === "mixto" ? num(e.altura_lindero_em_m) : null;
  const k = Math.min(K_MAX, FRENTE_MAX / frente, ALTO_MAX / Math.max(pl ?? 0, ue ?? 0, altoEM ?? 0, 30));
  const w = frente * k, x0 = (ANCHO - w) / 2, x1 = x0 + w;
  const y = (m) => SUELO - m * k;
  const caja = (a, b, h0, h1) => ({ x: r1(a), y: r1(y(h1)), w: r1(b - a), h: r1((h1 - h0) * k) });

  // Lo que podria sumar, por encima de la UE, con sus separaciones laterales
  const suma = [];
  if (pl && ue && pl > ue) {
    const ret = casos?.[hab?.caso]?.retiros;
    const sep = ret?.laterales ? separaciones?.por_unidad_edificabilidad_m?.[e.unidad_edificabilidad] ?? 0 : 0;
    const ldp = ret?.ldp_lindero_em_m && e.lado_lindero_em ? ret.ldp_lindero_em_m : 0;
    const desde = ldp ? Math.min(pl, Math.max(ue, altoEM ?? ue)) : ue;   // caso B: los 3 m van por encima del lindero
    if (desde > ue) suma.push(caja(x0, x1, ue, desde));
    if (pl > desde) suma.push(caja(x0 + (sep + (e.lado_lindero_em === "izquierda" ? ldp : 0)) * k, x1 - (sep + (e.lado_lindero_em === "derecha" ? ldp : 0)) * k, desde, pl));
  }

  // Linderos: esquema, contra la medianera o separados
  const hEsq = Math.min(ue ?? 30, pl ?? Infinity) * 0.9;
  const em = e.lado_lindero_em === "derecha" ? "derecha" : "izquierda";
  const lindero = (lado) => {
    if (!tipo) return { lado, tipo: null, ...(lado === "izquierda" ? caja(-10, x0 - 3, 0, hEsq) : caja(x1 + 3, ANCHO + 10, 0, hEsq)) };
    const t = tipo === "mixto" ? (lado === em ? "em" : "pl") : tipo;
    const aire = t === "pl" ? Math.min(36, x0 * 0.4) : 3, h = t === "em" && altoEM ? altoEM : hEsq;
    return { lado, tipo: t, medido: t === "em" && !!altoEM, ...(lado === "izquierda" ? caja(-10, x0 - aire, 0, h) : caja(x1 + aire, ANCHO + 10, 0, h)) };
  };
  return {
    k, frente, ue, pl, caso: hab?.caso ?? null, mas: pl && ue && pl > ue ? r1(pl - ue) : null, suelo: SUELO, x0: r1(x0), x1: r1(x1),
    base: ue ? caja(x0, x1, 0, ue) : null, suma, linderos: [lindero("izquierda"), lindero("derecha")],
    yUE: ue ? r1(y(ue)) : null, yPL: pl ? r1(y(pl)) : null,
  };
}
