// Cabecera de la parcela: silueta con su eje (abre el mapa) y ficha con los datos del parcelario.
import { Icono } from "./marca.jsx";
import { filasFicha } from "./flujo.js";
import { pareceDireccion } from "./direcciones.js";

/** Silueta de la parcela con su forma real; tocarla abre el mapa. Sin parcela, el plano invita a elegirla en el mapa. */
export function Silueta({ geo, onMapa, smp }) {
  if (!geo) return (
    <button type="button" className="silueta vacia" onClick={() => onMapa?.(smp ?? null)} disabled={!onMapa} aria-label="Elegir la parcela en el mapa">
      <Icono.pin className="ico" /><span>{smp ? "Ver en el mapa" : "Elegir en el mapa"}</span>
    </button>
  );
  return (
    <button type="button" className="silueta" onClick={() => onMapa?.(smp)} disabled={!onMapa} aria-label="Ver la parcela en el mapa" title="Ver en el mapa">
      <svg viewBox={geo.viewBox} preserveAspectRatio="xMidYMid meet">
        {geo.ejes.map((d, i) => <path key={i} className="eje" d={d} />)}
        <path className="lote" d={geo.parcela} />
      </svg>
      <span>{geo.lado_m} m</span>
    </button>
  );
}

export function Ficha({ M, smp, via, geo, onMapa }) {
  if (!smp) return null;
  const norm = M.normalizarSMP?.(smp);
  if (!norm) return (
    <div className="ficha vacia">
      {pareceDireccion(smp) && onMapa
        ? <>Parece una dirección. <button type="button" className="ver-mapa" onClick={() => onMapa(smp)}>Buscar «{smp}» en el mapa</button></>
        : "Formato de SMP no reconocido. Usá sección-manzana-parcela, por ejemplo 45-86-9 o 045-086-009."}
    </div>
  );
  const P = M.parcela(smp);
  const fecha = M.version.parcelas?.fecha ?? "sin fecha declarada";
  if (!P) return <div className="ficha vacia">{norm}: no figura entre las parcelas con atributos CCA. Está fuera de los polígonos, ejes y franjas de borde del Plano 10.1 reconstruido, el SMP no existe o la parcela es posterior al parcelario CUR ({fecha}), por subdivisión o englobamiento.{M.parcelario?.indice_incluye_catalogados ? " Tampoco figura como catalogada en ese parcelario." : ""}</div>;
  const { corta, resto } = filasFicha(P, via);
  const enPagina = via === "rec";   // en Recibir los tres datos principales ya son campos de la pagina
  const fila = (x) => <div key={x.k} className="dato"><span>{x.rotulo}</span><b>{x.valor}</b><i className={x.origen}>{x.origen}</i></div>;
  return (
    <div className={"ficha corta" + (P.bordes.length ? " borde" : "")}>
      <div className="cabeza">
        <Silueta geo={geo} onMapa={onMapa} smp={norm} />
        {enPagina
          ? <p className="donde"><b>{P.barrio.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}, comuna {P.comuna}</b>Parcelario CUR, {fecha}</p>
          : <div className="tres">{corta.map(fila)}</div>}
      </div>
      {P.bordes.length > 0 && <p className="alerta">Parcela en borde dudoso del Plano 10.1 reconstruido ({P.bordes.join(", ")}). La pertenencia no se estima.</p>}
      {!enPagina && <p className="fuente-parcela">Parcelario CUR, {fecha}</p>}
      <details className="completa">
        <summary>Ficha completa</summary>
        {(enPagina ? [...corta, ...resto] : resto).map(fila)}
        <p className="identidad">La parcela se toma como figura en el parcelario CUR. Subdivisiones y englobamientos posteriores no están: confirmala con el certificado de información catastral.</p>
      </details>
    </div>
  );
}
