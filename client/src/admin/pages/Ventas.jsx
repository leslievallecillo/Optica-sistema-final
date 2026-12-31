import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { fmtDate, money } from "../../lib/format.js";
import { Badge, Empty, ErrorBox, Field, PageHead, Pagination, Skeleton } from "../ui.jsx";
import { Buscar } from "../Buscar.jsx";
import { Acciones } from "../Acciones.jsx";
import { useAuth } from "../Auth.jsx";

export default function Ventas() {
  useTitle("Ventas");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [texto, setTexto] = useState(q);
  const dq = useDebounced(texto);
  const set = useCallback((patch) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries({ page: "", ...patch })) v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); }, [params, setParams]);
  useEffect(() => { if (dq !== q) set({ q: dq }); }, [dq]); // eslint-disable-line
  const { data, meta, error, loading, reload } = useApi(`/admin/ventas?${new URLSearchParams([...params.entries()].filter(([, v]) => v))}`);
  const nav = useNavigate();
  const esAdmin = ["administrador", "gerente"].includes(useAuth().user.rol);
  const abrir = (v, accion) => () => nav(`/admin/ventas/${v.id}?accion=${accion}`);
  return (
    <>
      <PageHead title="Historial de ventas" sub="Ventas, saldos y estado de cobro."><Link className="abtn abtn--primary" to="/admin/ventas/nueva">Nueva venta</Link></PageHead>
      <div className="toolbar">
        <Buscar value={texto} onChange={setTexto} placeholder="Cliente o número de venta" sugerencias={(data ?? []).flatMap((v) => [v.cliente, v.numero])} />
        <Field label="Estado"><select value={params.get("estado") ?? ""} onChange={(e) => set({ estado: e.target.value })}><option value="">Todas</option><option value="pendiente">Pendientes de pago</option><option value="parcial">Pago parcial</option><option value="pagada">Pagadas</option><option value="anulada">Anuladas</option></select></Field>
        <Field label="Desde"><input type="date" value={params.get("desde") ?? ""} onChange={(e) => set({ desde: e.target.value })} /></Field>
        <Field label="Hasta"><input type="date" value={params.get("hasta") ?? ""} onChange={(e) => set({ hasta: e.target.value })} /></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay ventas con esos filtros"><Link className="abtn abtn--primary" to="/admin/ventas/nueva">Registrar una venta</Link></Empty> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th className="r">Total</th><th className="r">Saldo</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data.map((v) => <tr key={v.id}><td><Link to={`/admin/ventas/${v.id}`}>{v.numero}</Link></td><td>{fmtDate(v.fecha)}</td><td>{v.cliente} {v.clienteActivo === false && <Badge tone="bad">Cliente anulado</Badge>}</td><td className="r num">{money(v.total)}</td><td className="r num">{money(v.saldo)}</td><td><Badge tone={{ pendiente: "warn", parcial: "warn", pagada: "ok", anulada: "bad" }[v.estadoPago]}>{{ pendiente: "Pendiente", parcial: "Pago parcial", pagada: "Pagada", anulada: "Anulada" }[v.estadoPago]}</Badge></td>
            <td className="acts">{v.estadoPago !== "anulada" && <Link className="abtn abtn--ghost" to={`/admin/ventas/${v.id}/imprimir`}>Imprimir</Link>}<Acciones anulado={v.estadoPago === "anulada"} onEditar={abrir(v, "editar")} onAnular={esAdmin ? abrir(v, "anular") : undefined} onActivar={esAdmin ? abrir(v, "reactivar") : undefined} /></td></tr>)}</tbody>
        </table></div>))}
      <Pagination meta={meta} onPage={(p) => set({ page: String(p) })} />
    </>
  );
}
