// "¿Hacia dónde?": receptora sin parcela elegida. Por eje, las parcelas candidatas del
// índice. Todo es indeterminado: los linderos definen el caso y la Factibilidad fija la
// capacidad. No se afirma que la cifra quepa.
import { Icono } from "./marca.jsx";

const fmt = (n, d = 0) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: d });

export default function Destinos({ destinos, cifra, onElegir }) {
  if (!destinos) return null;
  const total = destinos.reduce((s, x) => s + x.candidatas.length, 0);
  return (
    <section className="resultado">
      <div className="box ind">
        <h2>¿Hacia dónde?</h2>
        <div className="cifra">{total}<em>parcelas candidatas</em></div>
        <p className="rotulo">{cifra?.valor ? `Para ubicar ${fmt(cifra.valor)} m² de CCA` : "Sin cifra de CCA cargada"}</p>
        <div className="veredicto ind"><b>Indeterminado</b><span>Los linderos definen el caso y la capacidad la fija la Factibilidad</span></div>
        <p className="linea-procedencia">Frente medido sobre el parcelario y Plano 10.1 reconstruido, CUR 10.1.4.1 y 10.1.4.2. Elegí una parcela para evaluarla.</p>
      </div>
      <div className="aviso"><Icono.info />Son candidatas por frente y por altura disponible. No se sabe si la cifra cabe: el excedente que no entra en la envolvente no se acumula (CUR 10.1).</div>

      {destinos.map((d) => (
        <details key={d.eje} className="detalle destino" open={d.candidatas.length > 0 && d.candidatas.length <= 8}>
          <summary>
            <span className="eje-nombre">{d.eje}<small>{d.tramo}</small></span>
            <span className="eje-n">{d.candidatas.length}</span>
          </summary>
          <div className="contenido">
            <p className="eje-resumen">
              Casos con plano límite: {d.casos.join(", ")}, hasta {d.plano_limite_max_m} m. Frente mínimo {d.frente_min_m} m.
              De {d.cuenta.total} parcelas frentistas: {d.candidatas.length} candidatas, {d.cuenta.frente_fuera_de_rango} con frente fuera de rango
              {d.cuenta.sin_medir ? `, ${d.cuenta.sin_medir} sin frente medido` : ""}{d.cuenta.sin_envolvente ? `, ${d.cuenta.sin_envolvente} sin envolvente sobre la UE` : ""}.
            </p>
            {d.cuenta.sin_medir === d.cuenta.total && <p className="ayuda">No se pudo medir el frente de estas parcelas: elegí una por SMP y cargá el frente a mano.</p>}
            {d.candidatas.length > 0 && (
              <div className="candidatas">
                {d.candidatas.map((c) => (
                  <button type="button" key={c.smp} className={"candidata" + (c.borde || c.catalogado_indicio ? " con-alerta" : "")} onClick={() => onElegir(c.smp)}>
                    <b>{c.smp}</b>
                    <span>{c.barrio}</span>
                    <span>Frente {fmt(c.frente_geom_m, 1)} m</span>
                    <span>{c.altura_sobre_ue_m !== null ? `${fmt(c.altura_sobre_ue_m, 1)} m sobre la UE` : `hasta ${c.plano_limite_m} m`}</span>
                    <span>Caso {c.casos_posibles.join(" o ")}</span>
                    {c.borde && <i>Borde dudoso</i>}
                    {c.catalogado_indicio && <i>Indicio de catalogado</i>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </details>
      ))}
    </section>
  );
}
