// Inicio: la primera pantalla cuando no se abre un enlace (diseño B).
// A la izquierda, la Ciudad en celdas de 170 m (esquema.gen.json, generado por generar-esquema.mjs);
// a la derecha, tres recorridos que iluminan su parte del esquema.
import { useEffect, useState } from "react";
import { ALCANCE, avisoLargo } from "@proyecto/motor/index.js";
import { destinoDePuerta } from "./flujo.js";

const EMISORES = [
  ["sur", "Obra nueva en el Sur", "Área de Desarrollo Prioritario Sur"],
  ["cat", "Inmueble catalogado", "Puesta en valor del bien completo"],
  ["apev", "Espacio verde", "Área de Promoción de Espacios Verdes"],
];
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
    ["Entorno Azopardo", [L["Entorno Azopardo"][0] - 30, L["Entorno Azopardo"][1] - 9], "eje"],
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

const Glifo = {
  genero: () => (
    <svg className="glifo" viewBox="0 0 130 110" aria-hidden="true">
      <polygon points="0,110 0,80 30,66 30,110" /><polygon points="36,110 36,58 70,40 70,110" />
      <polygon points="76,110 76,30 104,14 104,110" /><polygon points="110,110 110,0 130,0 130,110" />
    </svg>
  ),
  recibir: () => (
    <svg className="glifo" viewBox="0 0 130 110" aria-hidden="true">
      <rect x="0" y="62" width="30" height="48" opacity=".5" /><rect x="100" y="70" width="30" height="40" opacity=".5" />
      <rect x="36" y="54" width="58" height="56" opacity=".6" /><rect x="42" y="6" width="46" height="44" />
      <path d="M0 52 h130" strokeWidth="2.5" strokeDasharray="6 5" fill="none" className="lin" />
    </svg>
  ),
  consulta: () => (
    <svg className="glifo" viewBox="0 0 130 110" aria-hidden="true">
      <path d="M0 22 h130 M0 62 h130 M0 102 h130 M30 0 v110 M75 0 v110 M120 0 v110" fill="none" strokeWidth="2.5" className="lin" />
      <rect x="75" y="22" width="45" height="40" /><path d="M0 84 L130 40" strokeWidth="10" className="lin" fill="none" />
    </svg>
  ),
};

function Track({ f, n, titulo, sub, nota, abierto, setAbierto, setHover, children }) {
  return (
    <div className={`track t${n}` + (abierto === f ? " on" : "")}
      onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
      <i className="sw" />
      <button className="cab" type="button" aria-expanded={abierto === f} onClick={() => setAbierto(abierto === f ? null : f)}>
        <b>{titulo}</b><span>{sub}</span><span className="num">{nota}</span>
      </button>
      {Glifo[f]()}
      {abierto === f && children}
    </div>
  );
}

export default function Inicio({ M, onIr, hayMapa }) {
  const [D, setD] = useState(null);
  const [abierto, setAbierto] = useState(null); // recorrido fijado con un clic
  const [hover, setHover] = useState(null);      // recorrido o regimen bajo el puntero
  const [texto, setTexto] = useState("");
  const [mas, setMas] = useState(false);
  useEffect(() => { import("./esquema.gen.json").then((m) => setD(m.default)).catch(() => setD(false)); }, []);

  const ir = (puerta, arg) => { const d = destinoDePuerta(puerta, arg); if (d) onIr(d); };
  const filtro = hover ?? abierto;
  const pista = { abierto, setAbierto, setHover };

  return (
    <section className="inicio">
      <header className="titulo">
        <h1>¿Qué venís a hacer?</h1>
        <p>Obra nueva en el Sur, la puesta en valor de un catalogado o un espacio verde generan metros. Los ejes y el polígono receptor del Plano 10.1 los pueden recibir.</p>
      </header>

      <div className="cuerpo">
        <div className="lienzo">
          {D ? <Esquema D={D} filtro={filtro} /> : <p className="cargando">{D === false ? "No se pudo cargar el esquema." : "Cargando el esquema."}</p>}
        </div>

        <div className="tracks">
          <Track {...pista} f="genero" n={1} titulo="Genero CCA" sub="Tengo un proyecto o un inmueble que puede emitir capacidad." nota="Te estimamos cuántos m² generás">
            <div className="subs">
              {EMISORES.map(([v, t, s]) => (
                <button key={v} className="sub" type="button" onClick={() => ir("genero", v)}
                  onMouseEnter={() => setHover(v)} onFocus={() => setHover(v)} onMouseLeave={() => setHover("genero")}>
                  <span><strong>{t}</strong><small>{s}</small></span><i>→</i>
                </button>
              ))}
            </div>
          </Track>
          <Track {...pista} f="recibir" n={2} titulo="Quiero recibir CCA" sub="Tengo una parcela sobre un eje, o una cifra que busco dónde usar." nota="Te mostramos la envolvente que podrías alcanzar">
            <button className="ir" type="button" onClick={() => ir("recibir")}>Evaluar una parcela o ver candidatas →</button>
          </Track>
          <Track {...pista} f="consulta" n={3} titulo="Solo consulto" sub="Quiero saber qué dice el Plano 10.1 de una parcela." nota="Sin cálculo: la lectura de la parcela">
            <form className="busca" onSubmit={(x) => { x.preventDefault(); if (hayMapa) ir("consulta", texto); }}>
              <input type="text" value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="Av. Cabildo 1996 o 25-2-10" aria-label="Dirección o SMP" />
              <button type="submit" disabled={!hayMapa}>{hayMapa ? "Ver" : "Cargando"}</button>
            </form>
          </Track>
        </div>
      </div>

      <footer className="pie-inicio">
        <p className="aviso-inicio">
          {ALCANCE}{mas && <span className="mas"> {avisoLargo(M)}</span>}
          <button type="button" onClick={() => setMas(!mas)} aria-expanded={mas}>{mas ? "Menos" : "Más"}</button>
        </p>
        <p className="fuente">Esquema del Plano 10.1 reconstruido, no oficial, en celdas de 170 m. Parcelario: Buenos Aires Data (GCBA), CC BY 2.5 AR.</p>
      </footer>
    </section>
  );
}
