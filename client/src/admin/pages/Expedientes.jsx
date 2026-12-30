import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { fmtDate } from "../../lib/format.js";
import { Empty, ErrorBox, EstadoBadge, Field, PageHead, Pagination, Skeleton } from "../ui.jsx";
import { Buscar } from "../Buscar.jsx";
import { Acciones, useAccion, avisoVendido } from "../Acciones.jsx";
import { confirmar } from "../Alertas.jsx";

export default function Expedientes() {
  useTitle("Expedientes");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [texto, setTexto] = useState(q);
  const dq = useDebounced(texto);
  const set = useCallback((patch) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries({ page: "", ...patch })) v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); }, [params, setParams]);
  useEffect(() => { if (dq !== q) set({ q: dq }); }, [dq]); // eslint-disable-line
  const query = new URLSearchParams([...params.entries()].filter(([, v]) => v));
  const { data, meta, error, loading, reload } = useApi(`/admin/expedientes?${query}`);
  const nav = useNavigate(); const accion = useAccion(reload);
  return (
    <>
      <PageHead title="Expedientes" sub="Los más recientes primero.">
        <Link className="abtn abtn--primary" to="/admin/clientes/nuevo-expediente">Nuevo expediente</Link>
      </PageHead>
      <div className="toolbar">
        <Buscar value={texto} onChange={setTexto} placeholder="Cliente, beneficiario, cédula o expediente" sugerencias={(data ?? []).flatMap((e) => [e.cliente, e.beneficiario, e.numero])} />
        <Field label="Estado"><select value={params.get("estado") ?? ""} onChange={(e) => set({ estado: e.target.value })}><option value="">Todos</option><option value="abierto">Abiertos</option><option value="vendido">Vendidos</option><option value="anulado">Anulados</option></select></Field>
        <Field label="Desde"><input type="date" value={params.get("desde") ?? ""} onChange={(e) => set({ desde: e.target.value })} /></Field>
        <Field label="Hasta"><input type="date" value={params.get("hasta") ?? ""} onChange={(e) => set({ hasta: e.target.value })} /></Field>
        <Field label="Orden"><select value={params.get("orden") ?? "reciente"} onChange={(e) => set({ orden: e.target.value === "reciente" ? "" : e.target.value })}><option value="reciente">Más reciente</option><option value="antiguo">Más antiguo</option></select></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay expedientes con esos filtros"><Link className="abtn abtn--primary" to="/admin/clientes/nuevo-expediente">Crear un expediente</Link></Empty> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr><th>Número</th><th>Cliente</th><th>Beneficiario</th><th>Examen</th><th>Lente</th><th>Aro</th><th>Estado</th><th>Renovar</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data.map((e) => (
            <tr key={e.id}>
              <td><Link to={`/admin/expedientes/${e.id}`}>{e.numero}</Link></td><td>{e.cliente}</td><td>{e.beneficiario !== e.cliente ? e.beneficiario : <span className="muted">Mismo cliente</span>}</td>
              <td>{fmtDate(e.fechaExamen)}</td><td>{[e.tipoLenteNombre, e.tratamiento].filter(Boolean).join(", ") || <span className="muted">Sin definir</span>}</td>
              <td className="num">{e.codigoAro ?? ""}</td><td><EstadoBadge estado={e.estado} /></td><td>{fmtDate(e.renovarEn)}</td>
              <td className="acts"><Acciones anulado={e.estado === "anulado"} onEditar={async () => { if (e.estado !== "vendido" || await confirmar(avisoVendido("editar", e.numero))) nav(`/admin/expedientes/${e.id}/editar`); }}
                onAnular={() => accion(`/admin/expedientes/${e.id}`, { metodo: "DELETE", pregunta: e.estado === "vendido" ? avisoVendido("anular", e.numero) : `¿Anular el expediente ${e.numero}?`, hecho: "Expediente anulado" })}
                onActivar={() => accion(`/admin/expedientes/${e.id}/activar`, { pregunta: `¿Activar el expediente ${e.numero}? Si tenía una venta, también vuelve a activarse.`, hecho: "Expediente activado" })} /></td>
            </tr>))}</tbody>
        </table></div>))}
      <Pagination meta={meta} onPage={(p) => set({ page: String(p) })} />
    </>
  );
}
