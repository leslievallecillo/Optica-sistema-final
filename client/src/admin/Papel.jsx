import { useCallback, useRef, useState } from "react";
import { LOGO_BASE, useNegocio } from "../lib/store.js";
import { fmtDate } from "../lib/format.js";

// La hoja carta mide 816 px; si la pantalla es más angosta se reduce a escala, sin reacomodarse.
export function useEscala() {
  const [escala, setEscala] = useState(1);
  const obs = useRef(null);
  const ref = useCallback((el) => {
    obs.current?.disconnect();
    if (!el) return;
    obs.current = new ResizeObserver(([e]) => setEscala(Math.min(1, e.contentRect.width / 816)));
    obs.current.observe(el);
  }, []);
  return [ref, { "--escala": escala }];
}

// Encabezado común de facturas, recibos, proformas y cotizaciones: la óptica a la izquierda y el documento a la derecha.
export function Membrete({ titulo, numero, fecha }) {
  const n = useNegocio();
  return (
    <header className="hoja__enc">
      <div className="hoja__marca">
        <img src={n?.logoUrl || LOGO_BASE} alt="" className={n?.logoUrl ? "" : "es-base"} />
        <div>
          <strong>{n?.business_name ?? "Óptica 2020"}</strong>
          {n?.ruc && <p><b>RUC: {n.ruc}</b></p>}
          {n?.address && <p>{n.address}</p>}
          <p>{[n?.phone && `Tel. ${n.phone}`, n?.email].filter(Boolean).join("  ·  ")}</p>
        </div>
      </div>
      <table className="hoja__doc">
        <thead><tr><th colSpan="2">{titulo}</th></tr></thead>
        <tbody><tr><th>N.º</th><td>{numero}</td></tr><tr><th>Fecha</th><td>{fmtDate(fecha)}</td></tr></tbody>
      </table>
    </header>
  );
}

// Datos del cliente: su nombre en grande y debajo, en dos columnas, etiqueta y valor. Las filas vacías no salen.
export function Cliente({ titulo, nombre, filas, extra }) {
  return (
    <section className="hoja__cli">
      <p className="hoja__para">{titulo}</p>
      <h3>{nombre}</h3>
      <div>{[filas, extra].map((grupo, k) => (
        <dl key={k}>{grupo.filter(([, v]) => v).map(([et, v]) => <div key={et}><dt>{et}:</dt><dd>{v}</dd></div>)}</dl>))}</div>
    </section>
  );
}

// Pie: lo relativo al pago, en una sola línea.
export function Pie({ titulo, filas = [] }) {
  const datos = filas.filter(([, v]) => v);
  if (!datos.length) return null;
  return (
    <footer className="hoja__pie">
      <strong>{titulo}</strong>
      {datos.map(([et, v]) => <span key={et}>{et}: {v}</span>)}
    </footer>
  );
}
