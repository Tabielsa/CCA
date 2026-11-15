// Metodo y fuentes: de donde sale cada numero y que no hace la herramienta.
export default function Metodo({ M }) {
  const v = M.version;
  return (
    <section className="metodo">
      <header className="titulo">
        <h1>Método y fuentes</h1>
        <p>Cada coeficiente, umbral y plazo sale de la base de parámetros, con el artículo que lo fija.</p>
      </header>
      <div className="planos">
        <article>
          <h3>Normas</h3>
          <ul>{Object.entries(M.p._meta.normas).map(([k, t]) => <li key={k}>{t}</li>)}</ul>
        </article>
        <article>
          <h3>Versiones</h3>
          <ul>
            <li>Parametros {v.params.version}, cotejados el {v.params.cotejado}. Huella {v.params.sha256?.slice(0, 12) ?? "no calculada (conexión sin https)"}</li>
            <li>Territorio {v.territorio.version}. Huella {v.territorio.sha256?.slice(0, 12) ?? "no calculada (conexión sin https)"}</li>
            {v.parcelas && <li>Indice parcelario: {v.parcelas.filas.toLocaleString("es-AR")} parcelas</li>}
            {M.parcelario && <li>Parcelario: {M.parcelario.fuente}, {v.parcelas.fecha}. {M.parcelario.fecha_corte_nota} Publicado el {M.parcelario.fecha_publicacion.split("-").reverse().join("/")}, descargado el {M.parcelario.fecha_descarga.split("-").reverse().join("/")}. {M.parcelario.limitacion}</li>}
          </ul>
        </article>
        <article>
          <h3>Plano 10.1</h3>
          <p>{M.t._meta.geometria}</p>
          <p>{M.t._meta.naturaleza}</p>
          <p>{M.t._meta.regla_borde}</p>
        </article>
        <article className="oscuro">
          <h3>Límites de la herramienta</h3>
          <p>Es una estimación de gabinete. No reemplaza la Evaluación, la Consulta de Capacidad Emisora ni la Factibilidad ante el Organismo Competente.</p>
          <p>La parcela receptora no tiene capacidad en m²: el Código define una envolvente y la Factibilidad fija la capacidad.</p>
          <p>No existe una referencia pública de precio del m² de CCA que pueda presentarse como valor de mercado confirmado. La calculadora no muestra precios.</p>
        </article>
      </div>
    </section>
  );
}
