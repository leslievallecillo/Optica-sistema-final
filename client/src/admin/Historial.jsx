import { Link } from "react-router-dom";
import { useApi } from "../lib/hooks.js";
import { fmtDate, money } from "../lib/format.js";
import { ErrorBox, EstadoBadge, Skeleton } from "./ui.jsx";

// Todo lo que el cliente ha pedido antes: medidas, lente, montura y cuánto pagó.
export default function Historial({ clienteId }) {
  const { data, error } = useApi(`/admin/clientes/${clienteId}/historial`);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Skeleton rows={3} />;
  if (!data.length) return <p className="muted">Aún no tiene expedientes anteriores.</p>;
  return (
    <ul className="historial">{data.map((e) => (
      <li key={e.id}>
        <div className="historial__cab">
          <span><strong>{fmtDate(e.fechaExamen)}</strong> · <Link to={`/admin/expedientes/${e.id}`}>{e.numero}</Link> para {e.beneficiario}</span>
          <EstadoBadge estado={e.estado} />
        </div>
        <p>{e.tipoLente ? [e.tipoLente, e.materiales.join(" + "), e.tratamiento].filter(Boolean).join(", ") : "Sin lente definido"}{e.montura ? ` · Aro ${e.montura}` : ""}</p>
        <dl className="historial__rx"><dt>OD</dt><dd>{e.od || "Sin medidas"}</dd><dt>OI</dt><dd>{e.oi || "Sin medidas"}</dd></dl>
        <div className="historial__pie">
          <span className="muted">{e.venta ? <>Comprado el {fmtDate(e.venta.fecha)} en <Link to={`/admin/ventas/${e.venta.id}`}>{e.venta.numero}</Link> por {money(e.venta.precio)}</> : "Todavía no se ha vendido"}</span>
          <Link className="abtn abtn--ghost" to={`/admin/clientes/nuevo-expediente?clienteId=${clienteId}&copiar=${e.id}`}>Volver a pedir</Link>
        </div>
      </li>))}</ul>
  );
}
