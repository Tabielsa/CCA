// Parcelas consultadas hace poco: solo en este navegador (comodidad, no dato del calculo).
const CLAVE = "motor-cca.recientes";
const MAX = 8;

export function leerRecientes() {
  try { const v = JSON.parse(localStorage.getItem(CLAVE) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; }
  catch { return []; }
}

export function sumarReciente(smp) {
  if (!smp) return leerRecientes();
  const l = [smp, ...leerRecientes().filter((x) => x !== smp)].slice(0, MAX);
  try { localStorage.setItem(CLAVE, JSON.stringify(l)); } catch { /* sin almacenamiento: se sigue sin recientes */ }
  return l;
}

/** Enlace compartible: #p=SMP&v=rec|sur|cat|apev */
export function leerEnlace() {
  const q = new URLSearchParams(location.hash.replace(/^#/, ""));
  return { smp: q.get("p") || null, via: q.get("v") || null };
}
export function escribirEnlace(smp, via) {
  const h = smp ? `#p=${encodeURIComponent(smp)}${via ? `&v=${via}` : ""}` : "";
  if (location.hash !== h) history.replaceState(null, "", h || location.pathname + location.search);
}
