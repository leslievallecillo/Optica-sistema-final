import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../lib/api.js";
import { confirmar } from "../Alertas.jsx";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { fmtDate, money } from "../../lib/format.js";
import { Badge, Empty, ErrorBox, Field, PageHead, Pagination, Skeleton, useToast } from "../ui.jsx";
import { Buscar } from "../Buscar.jsx";
import { Acciones, useAccion } from "../Acciones.jsx";

export const ESTADO_COT = { vigente: ["ok", "Vigente"], vencida: ["warn", "Vencida"], convertida: ["neutral", "Vendida"], anulada: ["bad", "Anulada"] };

export default function Cotizaciones() {
  useTitle("Cotizaciones");
  const toast = useToast();
  const [texto, setTexto] = useState(""); const q = useDebounced(texto);
  const [estado, setEstado] = useState(""); const [page, setPage] = useState(1);
  const { data, meta, error, loading, reload } = useApi(`/admin/cotizaciones?${new URLSearchParams({ page, ...(q && { q }), ...(estado && { estado }) })}`);
  async function anular(x) {
    if (!(await confirmar(`¿Anular la cotización ${x.numero}?`))) return;
    try { await api(`/admin/cotizaciones/${x.id}/anular`, { method: "POST", body: {} }); toast("Cotización anulada"); reload(); } catch (e) { toast(e.message, "bad"); }
  }
  const accion = useAccion(reload);
  const nav = useNavigate();
  const editable = (x) => ["vigente", "vencida"].includes(x.estado);
  return (
    <>
      <PageHead title="Cotizaciones" sub="Precios entregados a clientes, con su fecha de vigencia."><Link to="/admin/cotizaciones/nueva" className="abtn abtn--primary">Nueva cotización</Link></PageHead>
      <div className="toolbar">
        <Buscar value={texto} onChange={(v) => { setTexto(v); setPage(1); }} placeholder="Cliente o número" sugerencias={(data ?? []).flatMap((x) => [x.cliente, x.numero])} />
        <Field label="Estado"><select value={estado} onChange={(e) => { setEstado(e.target.value); setPage(1); }}><option value="">Todas</option>{Object.entries(ESTADO_COT).map(([v, [, l]]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay cotizaciones"><Link to="/admin/cotizaciones/nueva" className="abtn abtn--primary">Hacer la primera</Link></Empty> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Válida hasta</th><th className="r">Total</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data.map((x) => <tr key={x.id}><td><Link to={`/admin/cotizaciones/${x.id}`}>{x.numero}</Link></td><td>{fmtDate(x.fecha)}</td><td>{x.cliente}</td><td>{fmtDate(x.validaHasta)}</td>
            <td className="r num">{money(x.total)}</td><td><Badge tone={ESTADO_COT[x.estado][0]}>{ESTADO_COT[x.estado][1]}</Badge></td>
            <td className="acts">{x.estado !== "anulada" && <Link className="abtn abtn--ghost" to={`/admin/cotizaciones/${x.id}?imprimir=1`}>Imprimir</Link>}{(editable(x) || x.estado === "anulada") && <Acciones anulado={x.estado === "anulada"} onEditar={() => nav(`/admin/cotizaciones/${x.id}/editar`)} onAnular={() => anular(x)} onActivar={() => accion(`/admin/cotizaciones/${x.id}/activar`, { hecho: "Cotización activada" })} />}</td></tr>)}</tbody>
        </table></div>))}
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}
