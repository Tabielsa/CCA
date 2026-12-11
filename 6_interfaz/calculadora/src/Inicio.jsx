// Inicio: la primera pantalla cuando no se abre un enlace. Tres puertas, segun lo que viene a hacer cada uno.
import { useState } from "react";
import { destinoDePuerta } from "./flujo.js";

const EMISORES = [
  ["sur", "Obra nueva en el Sur", "Área de Desarrollo Prioritario Sur"],
  ["cat", "Inmueble catalogado", "Catálogo de inmuebles protegidos"],
  ["apev", "Espacio verde", "Área de Promoción de Espacios Verdes"],
];

export default function Inicio({ onIr, hayMapa }) {
  const [genero, setGenero] = useState(false);
  const ir = (puerta, regimen) => { const d = destinoDePuerta(puerta, regimen); if (d) onIr(d); };
  return (
    <section className="inicio">
      <header className="titulo">
        <h1>¿Qué venís a hacer?</h1>
        <p>Elegí el recorrido. Siempre podés cambiar de lado o de régimen desde la calculadora.</p>
      </header>
      <div className="puertas">
        <article className={"puerta" + (genero ? " abierta" : "")}>
          <button type="button" className="puerta-principal" aria-expanded={genero} onClick={() => setGenero(!genero)}>
            <b>Genero CCA</b><span>Tengo un proyecto o un inmueble que puede emitir capacidad.</span>
          </button>
          {genero && (
            <div className="puerta-opciones">
              <p>¿Qué tenés?</p>
              {EMISORES.map(([v, t, s]) => (
                <button key={v} type="button" onClick={() => ir("genero", v)}><b>{t}</b><small>{s}</small></button>
              ))}
            </div>
          )}
        </article>
        <article className="puerta">
          <button type="button" className="puerta-principal" onClick={() => ir("recibir")}>
            <b>Quiero recibir CCA</b><span>Tengo una parcela, o busco dónde usar una cifra de CCA.</span>
          </button>
        </article>
        <article className="puerta">
          <button type="button" className="puerta-principal" onClick={() => ir("consulta")} disabled={!hayMapa}>
            <b>Solo consulto</b><span>Quiero ver en el mapa qué dice el Plano 10.1 de una parcela.</span>
          </button>
        </article>
      </div>
    </section>
  );
}
