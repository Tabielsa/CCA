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

// ---------------------------------------------------------------- enlace del calculo
// El enlace es la unidad de intercambio entre personas: lleva la parcela, el regimen,
// todo lo declarado y la huella de los parametros con que se calculo.
//   #p=SMP&v=rec|sur|cat|apev&d=<entradas en base64url>&h=<huella de parametros, 8>&c=<capitulo abierto>

const aB64 = (txt) => btoa(String.fromCharCode(...new TextEncoder().encode(txt))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

/** Entradas sin la parcela (va en p) ni campos vacios. */
function compactar(e) {
  const { parcela = {}, ...resto } = e ?? {};
  const { smp, ...par } = parcela;
  const limpio = (o) => {
    if (Array.isArray(o)) return o;
    if (o && typeof o === "object") {
      const r = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, limpio(v)]).filter(([, v]) => v !== undefined && !(v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length)));
      return Object.keys(r).length ? r : undefined;
    }
    return o;
  };
  return limpio({ ...resto, parcela: Object.keys(par).length ? par : undefined }) ?? {};
}

export function armarEnlace({ smp, via, e, huella, capitulo }) {
  const q = new URLSearchParams();
  if (smp) q.set("p", smp);
  if (via) q.set("v", via);
  const d = compactar(e);
  if (Object.keys(d).length) q.set("d", aB64(JSON.stringify(d)));
  if (huella) q.set("h", huella.slice(0, 8));
  if (capitulo) q.set("c", capitulo);
  return q.toString();
}

export function leerEnlace() {
  return parsearEnlace(location.hash);
}

/** Lee un hash de enlace (con o sin #). Sin efectos: se verifica en Node. */
export function parsearEnlace(hash) {
  const q = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  let datos = null, error = null;
  if (q.get("d")) { try { datos = JSON.parse(deB64(q.get("d"))); } catch { error = "El enlace trae datos que no se pueden leer: se abre solo la parcela."; } }
  return { smp: q.get("p") || null, via: q.get("v") || null, datos, huella: q.get("h") || null, capitulo: q.get("c") || null, error };
}

export function escribirEnlace(hash) {
  const h = hash ? `#${hash}` : "";
  if (location.hash !== h) history.replaceState(null, "", h || location.pathname + location.search);
}

export const urlCompleta = (hash) => `${location.origin}${location.pathname}#${hash}`;
