// Identidad Motor CCA (manual de marca): isotipo de planos superpuestos que
// suben como volumenes, en oliva, arena y terracota. Sin iconos literales de edificios.

export function Isotipo({ size = 44 }) {
  return (
    <svg width={size} height={size * 0.82} viewBox="0 0 120 98" aria-hidden="true">
      <polygon points="0,98 0,52 26,34 26,98" fill="#5A6B49" />
      <polygon points="30,98 30,31 58,12 58,98" fill="#5A6B49" />
      <polygon points="62,98 62,9 76,0 76,98" fill="#b9bfae" />
      <polygon points="80,98 80,30 120,56 120,98" fill="#8A6A4A" />
      <polygon points="62,9 76,0 120,28 120,40" fill="#5A6B49" opacity=".85" />
    </svg>
  );
}

export function Logotipo({ claro = true, compacto = false }) {
  return (
    <div className={"logotipo" + (claro ? " claro" : "")}>
      <Isotipo size={compacto ? 34 : 46} />
      <div className="palabra"><span>MOTOR</span><span>CCA</span></div>
    </div>
  );
}

// Iconografia geometrica, trazo simple
export const Icono = {
  pin: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><path d="M12 22s7-7.2 7-12.5A7 7 0 0 0 5 9.5C5 14.8 12 22 12 22z" fill="currentColor" /><circle cx="12" cy="9.5" r="2.6" fill="#EDE8DF" /></svg>),
  inicio: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>),
  calc: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><rect x="4" y="3" width="16" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="7" y="6" width="10" height="4" fill="currentColor" /><path d="M8 14h2M14 14h2M8 18h2M14 18h2" stroke="currentColor" strokeWidth="1.8" /></svg>),
  mapa: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M9 4v14M15 6v14" stroke="currentColor" strokeWidth="1.8" /></svg>),
  doc: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><path d="M6 2h8l4 4v16H6z" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M9 11h6M9 15h6M9 19h4" stroke="currentColor" strokeWidth="1.8" /></svg>),
  info: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 10.5v6M12 7v1.5" stroke="currentColor" strokeWidth="2" /></svg>),
  bajar: (p) => (<svg viewBox="0 0 24 24" width="16" height="16" {...p}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>),
};
