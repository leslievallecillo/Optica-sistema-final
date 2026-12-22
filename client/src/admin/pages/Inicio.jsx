import { Link } from "react-router-dom";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate } from "../../lib/format.js";
import { Badge, Empty, ErrorBox, Skeleton } from "../ui.jsx";
import { useAuth } from "../Auth.jsx";
import Dashboard from "./Dashboard.jsx";

const fechaLarga = () => { const t = new Date().toLocaleDateString("es-NI", { weekday: "long", day: "numeric", month: "long" }); return t[0].toUpperCase() + t.slice(1); };

export default function Inicio() {
  useTitle("Inicio");
  const { user, tiene } = useAuth();
  const { data, error, loading, reload } = useApi("/admin/inicio");
  return (
    <>
      <header className="inicio-head">
        <h1>Hola, {user.nombres}</h1>
        <p>{fechaLarga()}</p>
      </header>
      {tiene("dashboard") && <Dashboard embebido />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && <Skeleton />}
      {data && (
        <><h2 className="subhead__t">Para atender</h2>
        <div className="cols-2 reminders">
          <section aria-labelledby="h-citas">
            <h2 id="h-citas">Próximas citas <span className="count num">{data.proximasCitas.length}</span></h2>
            {data.proximasCitas.length === 0 ? <Empty title="No hay citas próximas"><Link to="/admin/citas" className="abtn abtn--primary">Agendar una cita</Link></Empty> : (
              <table className="table">
                <thead><tr><th>Fecha</th><th>Hora</th><th>Cliente</th><th>Motivo</th><th>Atiende</th></tr></thead>
                <tbody>{data.proximasCitas.map((c) => (
                  <tr key={c.id}><td>{fmtDate(c.fecha)}</td><td className="num">{c.hora}</td><td>{c.cliente}{c.telefono && <small className="sub">{c.telefono}</small>}</td><td>{c.motivo}</td><td>{c.profesional}</td></tr>
                ))}</tbody>
              </table>
            )}
          </section>
          <section aria-labelledby="h-renov">
            <h2 id="h-renov">Renovaciones de lentes <span className="count num">{data.renovaciones.length}</span></h2>
            {data.renovaciones.length === 0 ? <Empty title="Ninguna renovación próxima" /> : (
              <table className="table">
                <thead><tr><th>Cliente</th><th>Beneficiario</th><th>Renovar</th><th>Contacto</th></tr></thead>
                <tbody>{data.renovaciones.map((r) => (
                  <tr key={r.id}>
                    <td><Link to={`/admin/expedientes/${r.id}`}>{r.cliente}</Link></td><td>{r.beneficiario}</td>
                    <td>{fmtDate(r.renovarEn)} {r.vencida && <Badge tone="bad">Vencida</Badge>}</td><td className="num">{r.telefono ?? "Sin teléfono"}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </section>
        </div></>
      )}
    </>
  );
}
