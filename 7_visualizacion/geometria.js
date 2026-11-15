// Capa 7: geometria plana para los retiros (sin dependencias).
// Trabaja en metros locales (proyeccion equirectangular centrada en la parcela),
// suficiente a escala de parcela.

const R = 6371008.8;
const RAD = Math.PI / 180;

export function proyector(lon0, lat0) {
  const kx = Math.cos(lat0 * RAD) * RAD * R, ky = RAD * R;
  return { aLocal: ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky], aGeo: ([x, y]) => [x / kx + lon0, y / ky + lat0] };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

export function area(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}

/** Anillo exterior del poligono mayor, sin el vertice de cierre repetido. */
export function anilloExterior(geom) {
  const rings = geom.type === "Polygon" ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0]);
  const r = rings.reduce((a, b) => (area(b) > area(a) ? b : a));
  const ab = r.slice();
  if (ab.length > 1 && ab[0][0] === ab.at(-1)[0] && ab[0][1] === ab.at(-1)[1]) ab.pop();
  return ab;
}

export const centroide = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

function distPuntoSegmento(p, a, b) {
  const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t]));
}
export function distPuntoLinea(p, linea) {
  let m = Infinity;
  for (let i = 0; i < linea.length - 1; i++) m = Math.min(m, distPuntoSegmento(p, linea[i], linea[i + 1]));
  return m;
}

/** Recorta el poligono al semiplano dot(x - p0, n) >= d (Sutherland-Hodgman). */
export function recortar(poly, p0, n, d) {
  const dentro = (p) => dot(sub(p, p0), n) - d;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const fa = dentro(a), fb = dentro(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.length >= 3 ? out : [];
}

const distLineas = (p, lineas) => Math.min(...lineas.map((l) => distPuntoLinea(p, l)));

/** Lados de la parcela: frente (el mas cercano al eje), laterales izquierdo y derecho mirando desde la calle.
 *  @param lineasEje  lista de polilineas del eje, en metros locales */
export function lados(poly, lineasEje) {
  const c = centroide(poly);
  const edges = poly.map((a, i) => { const b = poly[(i + 1) % poly.length]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { a, b, m, l: len(sub(b, a)) }; }).filter((e) => e.l >= 1);
  const frente = edges.reduce((x, e) => (distLineas(e.m, lineasEje) < distLineas(x.m, lineasEje) ? e : x));
  const dir = unit(sub(frente.b, frente.a));
  let n = [-dir[1], dir[0]];
  if (dot(sub(c, frente.m), n) < 0) n = [dir[1], -dir[0]];   // normal hacia el interior
  const derecha = [n[1], -n[0]];                              // mirando hacia el interior desde la calle
  const laterales = edges.filter((e) => e !== frente && Math.abs(dot(unit(sub(e.b, e.a)), dir)) < 0.7);
  const lado = (sgn) => laterales.filter((e) => sgn * dot(sub(e.m, c), derecha) > 0).reduce((x, e) => (!x || e.l > x.l ? e : x), null);
  const normalInterior = (e) => { const dd = unit(sub(e.b, e.a)); let nn = [-dd[1], dd[0]]; if (dot(sub(c, e.m), nn) < 0) nn = [dd[1], -dd[0]]; return nn; };
  return { frente: { ...frente, n }, izquierda: lado(-1), derecha: lado(1), normalInterior, distFrenteEje: distLineas(frente.m, lineasEje) };
}
