// Capa 3: contiguidad de parcelas para el englobamiento (L2). Sin dependencias.
// Trabaja sobre las geometrias de 3_territorio/visor/receptoras.geojson (WGS84),
// pasadas a metros locales. Dos parcelas son linderas si sus contornos estan a
// menos de TOLERANCIA_M (comparten lado en el parcelario).

export const TOLERANCIA_M = 0.5;

const R = 6371008.8, RAD = Math.PI / 180;
const anillos = (g) => (g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]));

function aLocal(lon0, lat0) {
  const kx = Math.cos(lat0 * RAD) * RAD * R, ky = RAD * R;
  return ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky];
}
function distPuntoSeg(p, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / (abx * abx + aby * aby || 1)));
  return Math.hypot(p[0] - (a[0] + abx * t), p[1] - (a[1] + aby * t));
}
function distAnillos(A, B) {
  let m = Infinity;
  for (const [X, Y] of [[A, B], [B, A]]) {
    for (const p of X) for (let i = 0; i < Y.length - 1; i++) { m = Math.min(m, distPuntoSeg(p, Y[i], Y[i + 1])); if (m === 0) return 0; }
  }
  return m;
}

/** Distancia minima en metros entre dos parcelas (features GeoJSON). */
export function distanciaParcelas(fa, fb) {
  const [lon0, lat0] = anillos(fa.geometry)[0][0];
  const L = aLocal(lon0, lat0);
  let m = Infinity;
  for (const a of anillos(fa.geometry)) for (const b of anillos(fb.geometry)) m = Math.min(m, distAnillos(a.map(L), b.map(L)));
  return m;
}

/**
 * Verifica que un conjunto de parcelas forme un solo bloque contiguo.
 * @returns { contiguas: true|false, componentes: [[smp...]], faltan: [smp sin geometria] }
 */
export function verificarContiguidad(features, smps) {
  const porSmp = new Map(features.map((f) => [String(f.properties.smp).toUpperCase(), f]));
  const fs = [], faltan = [];
  for (const s of smps) { const f = porSmp.get(String(s).toUpperCase()); f ? fs.push(f) : faltan.push(s); }
  if (faltan.length) return { contiguas: null, componentes: [], faltan };
  const n = fs.length, padre = [...Array(n).keys()];
  const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (distanciaParcelas(fs[i], fs[j]) <= TOLERANCIA_M) padre[raiz(i)] = raiz(j);
  }
  const grupos = new Map();
  fs.forEach((f, i) => { const r = raiz(i); grupos.set(r, [...(grupos.get(r) ?? []), f.properties.smp]); });
  const componentes = [...grupos.values()];
  return { contiguas: componentes.length === 1, componentes, faltan };
}

/** Parcelas linderas a un conjunto, frentistas al mismo eje (para sugerir que agregar). */
export function linderasSobreEje(features, smps, eje) {
  const set = new Set(smps.map((s) => String(s).toUpperCase()));
  const base = features.filter((f) => set.has(String(f.properties.smp).toUpperCase()));
  return features.filter((f) => !set.has(String(f.properties.smp).toUpperCase()) && f.properties.eje === eje
    && base.some((b) => distanciaParcelas(b, f) <= TOLERANCIA_M));
}
