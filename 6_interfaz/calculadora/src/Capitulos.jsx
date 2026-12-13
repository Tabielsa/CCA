// Banda de capitulos numerados y un capitulo por pantalla (etapa 5.2, paso 3).
// La logica (que capitulos hay, su estado, el anterior y el siguiente) esta en flujo.js.
import { capitulos, estadoCapitulo, vecinos } from "./flujo.js";

const NOMBRE = { completo: "completo", falta: "falta", no_aplica: "no aplica" };

/**
 * via: regimen. e: lo cargado. r: resultado del motor. actual / ir: capitulo abierto.
 * resultado: rotulo del capitulo final en pantallas angostas ("Resultado" o "¿Hacia dónde?"), o null.
 */
export default function Capitulos({ via, e, r, actual, ir, resultado, children }) {
  const caps = capitulos(via);
  const { anterior, siguiente } = vecinos(via, actual, !!resultado);
  const titulo = (id) => (id === "resultado" ? resultado : caps.find((c) => c.id === id)?.titulo);
  const pasar = (id) => { ir(id); requestAnimationFrame(() => document.querySelector(".capitulos")?.scrollIntoView({ block: "nearest", behavior: "smooth" })); };
  return (
    <div className="capitulos">
      <ol className="banda" role="tablist" aria-label="Capítulos">
        {caps.map((c, i) => {
          const est = estadoCapitulo(via, e, r, c.id);
          return (
            <li key={c.id}>
              <button type="button" role="tab" aria-selected={actual === c.id} className={"cap " + est + (actual === c.id ? " abierto" : "")}
                onClick={() => pasar(c.id)} title={`${c.titulo}: ${NOMBRE[est]}`}>
                <b>{i + 1}</b><span>{c.titulo}</span>
              </button>
            </li>
          );
        })}
        {resultado && (
          <li className="solo-angosto">
            <button type="button" role="tab" aria-selected={actual === "resultado"} className={"cap final" + (actual === "resultado" ? " abierto" : "")} onClick={() => pasar("resultado")}>
              <b>→</b><span>{resultado}</span>
            </button>
          </li>
        )}
      </ol>
      <div className="capitulo-cuerpo">
        {actual !== "resultado" && <h3 className="titulo-capitulo">{titulo(actual)}</h3>}
        {children}
      </div>
      <nav className="pasos-nav">
        {anterior ? <button type="button" onClick={() => pasar(anterior)}>← {titulo(anterior)}</button> : <span />}
        {siguiente && <button type="button" className={"siguiente" + (siguiente === "resultado" ? " solo-angosto" : "")} onClick={() => pasar(siguiente)}>{titulo(siguiente)} →</button>}
      </nav>
    </div>
  );
}
