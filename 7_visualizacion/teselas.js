// Capa 7: parcelario completo en teselas (exportadas por 3_territorio/construccion/exportar_teselas.py).
// Sin dependencias: decodifica, elige las teselas visibles y clasifica cada parcela con su
// registro del indice (el mismo que usa el motor), para colorearla en el mapa.

/** Tesela codificada -> features GeoJSON con smp y, si el parcelario la marca, catalogada. */
export function decodificarTesela(t, escala = 1e6) {
  return t.p.map(([smp, anillos, cat]) => ({
    type: "Feature",
    properties: { smp, catalogada: cat === 1 },
    geometry: {
      type: "MultiPolygon",
      coordinates: anillos.map((d) => {
        const pts = [];
        let x = 0, y = 0;
        for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; pts.push([x / escala, y / escala]); }
        pts.push(pts[0]);
        return [pts];
      }),
    },
  }));
}

/** Claves de las teselas cuya caja corta la vista [oeste, sur, este, norte]. */
export function teselasVisibles(indice, [w, s, e, n]) {
  return Object.entries(indice.teselas).filter(([, b]) => b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s).map(([k]) => k);
}

/** Teselas que contienen las parcelas de la manzana del SMP (normalizado). */
export function teselasDeSmp(indice, smp) {
  const m = String(smp ?? "").toUpperCase().split("-").slice(0, 2).join("-");
  const v = indice.manzanas?.[m];
  return v ? (Array.isArray(v) ? v : [v]) : [];
}

/**
 * Categoria de la parcela para el mapa, a partir del registro del indice (o null si no figura).
 * Es una lectura del Plano 10.1 reconstruido, no un resultado: el resultado lo da el motor.
 */
export function categoriaParcela(P, catalogada = false) {
  if (!P) return catalogada ? "catalogado" : "fuera";
  if (P.bordes?.length) return "borde";
  if (P.poligono_receptor || P.ejes?.length || P.calle_por_contexto) return "receptora";
  if (P.poligono_emisor) return "emisor";
  if (P.poligono_apev) return "apev";
  if (P.catalogado > 0) return "catalogado";
  if (P.adps) return "adps";
  return "fuera";
}

/** Caja [o, s, e, n] de una feature. */
export function cajaFeature(f) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const pol of f.geometry.coordinates) for (const [x, y] of pol[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b;
}

/** Teselas cuya caja contiene el punto (con un margen en grados). */
export function teselasEnPunto(indice, [lon, lat], margen = 0.0004) {
  return teselasVisibles(indice, [lon - margen, lat - margen, lon + margen, lat + margen]);
}

const R = 6371008.8, RAD = Math.PI / 180;
function dentro([x, y], anillo) {
  let c = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function distSeg(p, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / (abx * abx + aby * aby || 1)));
  return Math.hypot(p[0] - (a[0] + abx * t), p[1] - (a[1] + aby * t));
}

/**
 * Parcela que contiene el punto o, si cae en la calle (el normalizador geocodifica sobre el eje),
 * la mas cercana dentro de maxM metros. Devuelve { feature, distancia_m } o null.
 */
export function parcelaEnPunto(features, [lon, lat], maxM = 30) {
  const kx = Math.cos(lat * RAD) * RAD * R, ky = RAD * R;
  const L = ([x, y]) => [(x - lon) * kx, (y - lat) * ky];
  let mejor = null;
  for (const f of features) {
    for (const pol of f.geometry.coordinates) {
      const anillo = pol[0].map(L);
      if (dentro([0, 0], anillo)) return { feature: f, distancia_m: 0 };
      for (let i = 0; i < anillo.length - 1; i++) {
        const d = distSeg([0, 0], anillo[i], anillo[i + 1]);
        if (d <= maxM && (!mejor || d < mejor.distancia_m)) mejor = { feature: f, distancia_m: Math.round(d * 10) / 10 };
      }
    }
  }
  return mejor;
}
