// Inicio: la primera pantalla cuando no se abre un enlace (diseño B).
// A la izquierda, la Ciudad en celdas de 170 m (esquema.gen.json, generado por generar-esquema.mjs);
// a la derecha, tres planos llenos que iluminan su parte del esquema. Al tocar uno, el dibujo deja lugar a sus opciones.
import { useEffect, useState } from "react";
import { ALCANCE, avisoLargo } from "@proyecto/motor/index.js";
import { destinoDePuerta } from "./flujo.js";

const CAPAS = ["fuera", "adps", "apev", "emi", "cat", "rec"];

function Esquema({ D, filtro }) {
  const L = D.labels;
  const ori = L["Barracas"], dest = L["Av. Cabildo"];
  const rot = [
    ["Sur emisor", [49, 85], "sur"],
    ["Av. Cabildo", [dest[0] + 4, dest[1]], "eje"],
    ["Av. Córdoba", [L["Av. Cordoba 1"][0] + 3, L["Av. Cordoba 1"][1] + 1], "eje"],
    ["Av. Rivadavia", [L["Av. Rivadavia 1"][0] + 1, L["Av. Rivadavia 1"][1] - 3], "eje"],
    ["Av. Alberdi", [L["Av. Alberdi"][0] + 6, L["Av. Alberdi"][1] + 1], "eje"],
    ["Av. Acoyte", [L["Av. Acoyte"][0] + 3, L["Av. Acoyte"][1] + 1], "eje"],
    ["Azopardo", [L["Entorno Azopardo"][0] - 18, L["Entorno Azopardo"][1] - 8.5], "eje"],
    ["Catalogados", [65, 16], "claro cat"],
    ["Espacios verdes", [13, 50.5], "claro apev"],
  ];
  return (
    <svg viewBox={`-2 -2 ${D.W + 4} ${D.H + 4}`} data-f={filtro ?? undefined} role="img"
      aria-label="Esquema de la Ciudad: el Área de Desarrollo Prioritario Sur y los polígonos emisores en terracota, los catalogados en pizarra, los ejes receptores en oliva, y una flecha del sur al norte">
      <defs>
        <marker id="punta" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M0 0L6 3L0 6z" fill="#2E3E46" />
        </marker>
      </defs>
      {CAPAS.map((k) => D.paths[k] && <path key={k} d={D.paths[k]} className={"c c-" + k} />)}
      <path d={D.ejes.join(" ")} className="ejes" />
      {ori && dest && <path className="arco" markerEnd="url(#punta)"
        d={`M${ori[0] - 4} ${ori[1] + 4} C ${ori[0] - 50} ${ori[1] - 4}, ${dest[0] - 22} ${dest[1] + 40}, ${dest[0] - 1} ${dest[1] + 9}`} />}
      {rot.map(([t, [x, y], c]) => <text key={t} x={x} y={y} className={"rot " + c}>{t}</text>)}
    </svg>
  );
}

const Ventanas = ({ y, color }) => (
  <g fill={color}>{[y, y + 38].flatMap((v) => [152, 185, 218].map((x) => <rect key={x + "-" + v} x={x} y={v} width="16" height="22" />))}</g>
);
const Dibujo = {
  genero: () => (
    <svg viewBox="0 0 330 220" aria-hidden="true">
      <g fill="#fff" opacity=".18"><polygon points="70,220 70,150 130,128 130,220" /><polygon points="256,220 256,118 330,146 330,220" /></g>
      <rect x="138" y="120" width="110" height="100" fill="#EDE8DF" /><Ventanas y={136} color="#8A6A4A" />
      <path d="M138 108h110" stroke="#EDE8DF" strokeWidth="3" strokeDasharray="8 7" />
      <rect x="164" y="26" width="110" height="46" fill="#2E3E46" />
      <path d="M193 100V84M185 92l8-9 8 9" stroke="#EDE8DF" strokeWidth="4" fill="none" />
    </svg>
  ),
  recibir: () => (
    <svg viewBox="0 0 330 220" aria-hidden="true">
      <g fill="#fff" opacity=".18"><rect x="58" y="112" width="72" height="108" /><rect x="256" y="112" width="74" height="108" /></g>
      <rect x="138" y="112" width="110" height="108" fill="#EDE8DF" /><Ventanas y={130} color="#5A6B49" />
      <rect x="156" y="58" width="74" height="50" fill="#2E3E46" />
      <path d="M120 30h146" stroke="#EDE8DF" strokeWidth="3" strokeDasharray="8 7" />
      <path d="M193 6v36M185 34l8 9 8-9" stroke="#EDE8DF" strokeWidth="4" fill="none" />
    </svg>
  ),
  consulta: () => (
    <svg viewBox="0 0 330 220" aria-hidden="true">
      <path fill="#fff" opacity=".16" d="M60 220V96l62-14v138zM128 220V80l44-10v72l-8 78zM232 220l6-92 42-10v102zM286 220V116l44-10v114zM128 72l44-10V0h-44zM60 88l62-14V0H60zM238 48l42-10V0h-42zM286 36l44-10V0h-44z" />
      <path d="M178 220l6-80V67l48-11v64l-7 100z" fill="#b98f69" />
      <circle cx="207" cy="104" r="17" fill="#EDE8DF" /><circle cx="207" cy="104" r="6" fill="#2E3E46" />
    </svg>
  ),
};

function Plano({ f, titulo, sub, abierto, setAbierto, setHover, children }) {
  const on = abierto === f;
  return (
    <div className={`plano-inicio pi-${f}` + (on ? " on" : "")} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
      {!on && Dibujo[f]()}
      <button className="cab" type="button" aria-expanded={on} onClick={() => setAbierto(on ? null : f)}><b>{titulo}</b><span>{sub}</span></button>
      {on && children}
    </div>
  );
}

const GENERAR = [["sur", "Obra nueva en el Sur"], ["cat", "Edificio catalogado"], ["apev", "Espacio verde"]];
const RECIBIR = [["tengo", "Tengo una parcela"], ["busco", "Busco una parcela"]];

export default function Inicio({ M, onIr, hayMapa }) {
  const [D, setD] = useState(null);
  const [abierto, setAbierto] = useState(null); // plano fijado con un clic
  const [hover, setHover] = useState(null);      // plano u opcion bajo el puntero
  const [texto, setTexto] = useState("");
  const [mas, setMas] = useState(false);
  useEffect(() => { import("./esquema.gen.json").then((m) => setD(m.default)).catch(() => setD(false)); }, []);

  const ir = (puerta, arg) => { const d = destinoDePuerta(puerta, arg); if (d) onIr(d); };
  const pista = { abierto, setAbierto, setHover };
  const opcion = (puerta, k, t, foco) => (
    <button key={k} type="button" onClick={() => ir(puerta, k)} onMouseEnter={() => setHover(foco)} onFocus={() => setHover(foco)} onBlur={() => setHover(null)}>{t}</button>
  );

  return (
    <section className="inicio">
      <div className="lienzo">
        <h1>¿Qué venís a hacer?</h1>
        {D ? <Esquema D={D} filtro={hover ?? abierto} /> : <p className="cargando">{D === false ? "No se pudo cargar el esquema." : "Cargando el esquema."}</p>}
        <p className="aviso-inicio">
          {ALCANCE}{mas && <span className="mas"> {avisoLargo(M)}</span>}
          <button type="button" onClick={() => setMas(!mas)} aria-expanded={mas}>{mas ? "Menos" : "Más"}</button>
        </p>
        <p className="fuente">Esquema del Plano 10.1 reconstruido, no oficial, en celdas de 170 m. Parcelario: Buenos Aires Data (GCBA), CC BY 2.5 AR.</p>
      </div>
      <div className="planos-inicio">
        <Plano {...pista} f="genero" titulo="Generar CCA" sub="Cuántos m² genera tu proyecto.">
          <div className="opciones-inicio">{GENERAR.map(([k, t]) => opcion("genero", k, t, k))}</div>
        </Plano>
        <Plano {...pista} f="recibir" titulo="Recibir CCA" sub="Cuánto más alto puede ir tu edificio.">
          <div className="opciones-inicio">{RECIBIR.map(([k, t]) => opcion("recibir", k, t, "recibir"))}</div>
        </Plano>
        <Plano {...pista} f="consulta" titulo="Consultar" sub="Qué dice el Plano 10.1 de una parcela.">
          <form className="opciones-inicio busca" onSubmit={(x) => { x.preventDefault(); if (hayMapa) ir("consulta", texto); }}>
            <input type="text" value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="Av. Cabildo 1996 o 25-2-10" aria-label="Dirección o SMP" />
            <button type="submit" disabled={!hayMapa}>{hayMapa ? "Ver" : "Cargando"}</button>
          </form>
        </Plano>
      </div>
    </section>
  );
}
