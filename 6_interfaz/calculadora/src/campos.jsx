// Campos de formulario. Sin cajas redondeadas ni lineas genericas: planos llenos.
//
// Sugerencias: cualquier valor que la herramienta infiere (del parcelario, del Plano 10.1
// reconstruido o de un calculo anterior) se muestra en el campo con otro estilo y su
// procedencia al lado. Es editable: "Usar" lo confirma como dato del usuario; escribir
// o elegir otro valor lo reemplaza. Nunca es un valor fijo.

import { useEffect, useState } from "react";
import { nombreVisible, leerNumero, conOtraParcela } from "./flujo.js";
import { pareceDireccion } from "./direcciones.js";
import { esFecha } from "@proyecto/motor/index.js";
const ETIQ_TIPO = { oficial: "Dato oficial", estimado: "Estimación", indicio: "Indicio", calculo: "Cálculo anterior", medido: "Medición" };

function Procedencia({ sug, usar }) {
  if (!sug) return null;
  return (
    <span className={"procedencia " + sug.tipo}>
      <b>Sugerido</b> {ETIQ_TIPO[sug.tipo] ?? ""}: {sug.procedencia}
      {usar && <button type="button" onClick={usar}>Usar</button>}
    </span>
  );
}

export function Campo({ etiqueta, nota, children, sug, usar, sugerido, ancla }) {
  return (
    <div id={ancla} className={"campo" + (sugerido ? " con-sugerencia" : "")}>
      <label>
        {typeof etiqueta === "string" ? nombreVisible(etiqueta) : etiqueta}
        {nota && <span className="art">{nota}</span>}
        {sugerido && <Procedencia sug={sug} usar={usar} />}
      </label>
      <div className="control">{children}</div>
    </div>
  );
}

const fmtSug = (v) => (typeof v === "boolean" ? (v ? "Sí" : "No") : v);

/** Medidas y superficies: vacio borra el dato y un negativo no se acepta. */
export const numero = (texto, set) => { if (texto === "") set(undefined); else if (Number(texto) >= 0) set(Number(texto)); };

export function Num({ etiqueta, nota, valor, set, paso = 1, unidad, sug, ancla }) {
  const sugerido = valor === undefined && sug && sug.valor !== undefined && sug.valor !== null;
  return (
    <Campo ancla={ancla} etiqueta={etiqueta} nota={nota} sug={sug} sugerido={sugerido} usar={() => set(Number(sug.valor))}>
      <input type="number" min={0} step={paso} className={sugerido ? "sugerido" : ""} value={valor ?? (sugerido ? sug.valor : "")}
        onChange={(e) => numero(e.target.value, set)} />
      {unidad && <span className="unidad">{unidad}</span>}
    </Campo>
  );
}

/** Eventos del campo de parcela: SMP (se normaliza al salir) o direccion (Enter la busca en el mapa). */
export function entradaParcela({ M, e, set, onBuscar }) {
  const poner = (v) => set(conOtraParcela(e, v || undefined, M.normalizarSMP));
  return {
    type: "text", value: e.parcela?.smp ?? "", placeholder: "000-000-000",
    onChange: (x) => poner(x.target.value),
    onBlur: (x) => { const v = x.target.value.trim(), n = M.normalizarSMP?.(v); if ((n || v) !== x.target.value) poner(n || v); },
    onKeyDown: (x) => { if (x.key !== "Enter") return; const v = x.target.value.trim(); if (!M.normalizarSMP?.(v) && pareceDireccion(v)) onBuscar?.(v); },
  };
}

/** Numero escrito con coma dentro de una celda. En verde si viene del parcelario; vaciarlo vuelve a ese valor. */
export function Medida({ id, etiqueta, valor, sug, set, unidad = "m", miles = false, ph }) {
  const [texto, setTexto] = useState(null);   // lo que se esta tipeando
  const sugerido = valor === undefined && sug?.valor != null;
  const v = valor ?? (sugerido ? sug.valor : undefined);
  const escribir = (t) => { setTexto(t); const n = leerNumero(t, miles); if (t.trim() === "") set(undefined); else if (n !== null) set(n); };
  return (
    <label className={"celda" + (sugerido ? " del-parcelario" : "")} htmlFor={id} title={sugerido ? sug.procedencia : undefined}>
      <span>{etiqueta}</span>
      <div><input id={id} type="text" inputMode="decimal" placeholder={ph} value={texto ?? (v === undefined ? "" : Number(v).toLocaleString("es-AR", { maximumFractionDigits: 2 }))}
        onChange={(x) => escribir(x.target.value)} onBlur={() => setTexto(null)} />{unidad}</div>
    </label>
  );
}

export function Texto({ etiqueta, nota, valor, set, ph }) {
  return (
    <Campo etiqueta={etiqueta} nota={nota}>
      <input type="text" value={valor ?? ""} placeholder={ph} onChange={(e) => set(e.target.value === "" ? undefined : e.target.value)} />
    </Campo>
  );
}

/** Fecha: el navegador entrega AAAA-MM-DD, y mientras se tipea el año entrega 0002, 0020 y 0201. Eso queda en el campo
 *  y no pasa al calculo hasta ser una fecha. Si por enlace llega otra cosa, se avisa y se puede borrar. */
export function Fecha({ etiqueta, nota, valor, set }) {
  const ok = valor === undefined || esFecha(valor);
  const cargada = ok && valor ? valor.slice(0, 10) : "";
  const [texto, setTexto] = useState(cargada);
  useEffect(() => setTexto(cargada), [cargada]);
  const escribir = (v) => { setTexto(v); if (v === "") set(undefined); else if (esFecha(v)) set(v); };
  return (
    <Campo etiqueta={etiqueta} nota={nota}>
      <input type="date" aria-label={etiqueta} value={texto} onChange={(e) => escribir(e.target.value)} onBlur={() => setTexto(cargada)} />
      {!ok && <span className="fecha-invalida">«{String(valor)}» no es una fecha válida. <button type="button" onClick={() => set(undefined)}>Borrar</button></span>}
    </Campo>
  );
}

export function Sel({ etiqueta, nota, valor, set, opciones, vacio = "Sin declarar", sug, ancla }) {
  const sugerido = valor === undefined && sug && sug.valor !== undefined && sug.valor !== null;
  const actual = valor ?? (sugerido ? String(sug.valor) : "");
  return (
    <Campo ancla={ancla} etiqueta={etiqueta} nota={nota} sug={sug} sugerido={sugerido} usar={() => set(sug.valor)}>
      <select className={sugerido ? "sugerido" : ""} value={actual === false ? "" : actual} onChange={(e) => set(e.target.value === "" ? undefined : e.target.value)}>
        {vacio !== null && <option value="">{vacio}</option>}
        {opciones.map((o) => (typeof o === "string" ? <option key={o} value={o}>{nombreVisible(o)}</option> : <option key={o.v} value={o.v}>{nombreVisible(o.t)}</option>))}
      </select>
    </Campo>
  );
}

/** Si / No / Sin declarar. Con sugerencia, el boton sugerido se marca distinto y la procedencia va al lado. */
export function Tri({ etiqueta, nota, valor, set, sug, ancla }) {
  const sugerido = valor === undefined && sug && typeof sug.valor === "boolean";
  const op = [[true, "Sí"], [false, "No"], [undefined, "Sin declarar"]];
  return (
    <Campo ancla={ancla} etiqueta={etiqueta} nota={nota} sug={sug ? { ...sug, procedencia: `${fmtSug(sug.valor)}. ${sug.procedencia}` } : sug} sugerido={sugerido} usar={() => set(sug.valor)}>
      <div className="tri" role="radiogroup">
        {op.map(([v, t]) => (
          <button key={t} type="button" aria-pressed={valor === v && !(sugerido && v === undefined)} className={sugerido && sug.valor === v ? "sugerido" : ""} onClick={() => set(v)}>{t}</button>
        ))}
      </div>
    </Campo>
  );
}

export function Fuente({ valor, set }) {
  const op = [
    { v: "catalogo", t: "Catálogo de Inmuebles Protegidos" },
    { v: "aph", t: "Documentación APH" },
    { v: "relevamiento", t: "Relevamiento" },
    { v: "constitucion_estado_parcelario", t: "Constitución del Estado Parcelario" },
    { v: "parcelario_cur", t: "Parcelario CUR (indicio)" },
    { v: "estimacion_propia", t: "Estimación propia (fotos, a ojo): no sirve para el trámite" },
  ];
  return (
    <select className="fuente" value={valor ?? ""} onChange={(e) => set(e.target.value || undefined)} title="Fuente del dato">
      <option value="">Fuente sin declarar</option>
      {op.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
    </select>
  );
}
