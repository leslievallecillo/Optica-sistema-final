import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money } from "../../lib/format.js";
import { Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Skeleton, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";

const SIGUIENTE = { taller: ["solicitado", "Marcar solicitado"], solicitado: ["en_proceso", "Marcar en proceso"], en_proceso: ["terminado", "Marcar terminado"], terminado: ["entregado", "Entregar al cliente"] };
const ESTADOS = [["activas", "En curso"], ["taller", "En taller"], ["solicitado", "Solicitados"], ["en_proceso", "En proceso"], ["terminado", "Terminados"], ["entregado", "Entregados"], ["cancelado", "Cancelados"]];

function Reclamos({ g, onClose }) {
  const toast = useToast();
  const { data, reload } = useApi(`/admin/entregas/garantias/${g.id}/reclamos`);
  const [motivo, setMotivo] = useState(""); const [msg, setMsg] = useState("");
  async function crear(e) {
    e.preventDefault(); setMsg("");
    try { await api(`/admin/entregas/garantias/${g.id}/reclamos`, { method: "POST", body: { motivo } }); setMotivo(""); toast("Reclamo registrado"); reload(); } catch (x) { setMsg(x.message); }
  }
  async function estado(id, estado) { try { await api(`/admin/entregas/reclamos/${id}`, { method: "PATCH", body: { estado } }); reload(); } catch (x) { toast(x.message, "bad"); } }
  return (
    <Modal title={`Reclamos de ${g.cliente}`} onClose={onClose} wide>
      <form className="form-a" onSubmit={crear}>
        <Field label="Nuevo reclamo" error={msg}><input value={motivo} onChange={(e) => setMotivo(maskTexto(e.target.value))} placeholder="Describe el problema" required minLength={5} maxLength={500} /></Field>
        <div><Button type="submit">Registrar reclamo</Button></div>
      </form>
      {data?.length === 0 ? <p className="muted">Sin reclamos.</p> : (
        <table className="table"><thead><tr><th>Fecha</th><th>Motivo</th><th>Estado</th></tr></thead>
          <tbody>{data?.map((r) => <tr key={r.id}><td>{fmtDate(r.fecha)}</td><td>{r.motivo}</td><td><select aria-label="Estado del reclamo" value={r.estado} onChange={(e) => estado(r.id, e.target.value)}>
            {[["pendiente", "Pendiente"], ["en_proceso", "En proceso"], ["resuelto", "Resuelto"], ["rechazado", "Rechazado"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td></tr>)}</tbody></table>)}
    </Modal>
  );
}

const RECLAMO = { pendiente: "Pendiente", en_proceso: "En proceso", resuelto: "Resuelto", rechazado: "Rechazado" };
const TITULOS = { entregas: ["Entregas", "Cada lente vendido pasa por taller hasta entregarse. La garantía empieza al entregar."], garantias: ["Garantías", "Vigencia de cada lente entregado y sus reclamos."], reclamos: ["Reclamos", "Reclamos de garantía de todos los clientes."] };

function ListaReclamos() {
  const toast = useToast();
  const [estado, setEstado] = useState("");
  const { data, error, loading, reload } = useApi(`/admin/entregas/reclamos${estado ? `?estado=${estado}` : ""}`);
  async function cambiar(id, e) { try { await api(`/admin/entregas/reclamos/${id}`, { method: "PATCH", body: { estado: e } }); toast("Reclamo actualizado"); reload(); } catch (x) { toast(x.message, "bad"); } }
  return (
    <>
      <div className="toolbar"><Field label="Estado"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos</option>{Object.entries(RECLAMO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay reclamos" /> : (
        <div className="scroll-x"><table className="table"><thead><tr><th>Fecha</th><th>Cliente</th><th>Expediente</th><th>Motivo</th><th>Estado</th></tr></thead>
          <tbody>{data.map((r) => <tr key={r.id}><td>{fmtDate(r.fecha)}</td><td>{r.cliente}<small className="sub">{r.venta}</small></td><td>{r.expediente}</td><td>{r.motivo}</td>
            <td><select aria-label="Estado del reclamo" value={r.estado} onChange={(e) => cambiar(r.id, e.target.value)}>{Object.entries(RECLAMO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td></tr>)}</tbody></table></div>))}
    </>
  );
}

export default function Entregas({ vista = "entregas" }) {
  useTitle(TITULOS[vista][0]);
  const toast = useToast();
  const [tab, setTab] = useState("activas");
  const [rec, setRec] = useState(null);
  const ord = useApi(vista === "entregas" ? `/admin/entregas?estado=${tab}` : null);
  const gar = useApi(vista === "garantias" ? "/admin/entregas/garantias" : null);
  async function avanzar(o) {
    const [estado] = SIGUIENTE[o.estado];
    if (estado === "entregado" && !window.confirm(`¿Entregar los lentes a ${o.cliente}? Se iniciará la garantía.`)) return;
    try { await api(`/admin/entregas/${o.id}`, { method: "PATCH", body: { estado } }); toast("Estado actualizado"); ord.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  async function cancelar(o) {
    if (!window.confirm("¿Cancelar esta orden de lente?")) return;
    try { await api(`/admin/entregas/${o.id}`, { method: "PATCH", body: { estado: "cancelado" } }); ord.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  return (
    <>
      <PageHead title={TITULOS[vista][0]} sub={TITULOS[vista][1]} />
      {vista === "reclamos" ? <ListaReclamos /> : <>
      {vista === "entregas" && <div className="tabs-a" role="tablist" aria-label="Vista">
        {ESTADOS.map(([v, l]) => <button key={v} role="tab" type="button" aria-selected={tab === v} onClick={() => setTab(v)}>{l}{ord.meta?.conteo?.[v] ? ` (${ord.meta.conteo[v]})` : ""}</button>)}
      </div>}
      {vista === "entregas" ? <>
        {ord.error && <ErrorBox error={ord.error} onRetry={ord.reload} />}
        {ord.loading && <Skeleton />}
        {ord.data && (ord.data.length === 0 ? <Empty title="No hay órdenes en este estado"><Link to="/admin/ventas/nueva" className="abtn abtn--primary">Registrar una venta</Link></Empty> : (
          <div className="scroll-x"><table className="table"><thead><tr><th>Cliente</th><th>Lente</th><th>Venta</th><th>Saldo</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{ord.data.map((o) => (
              <tr key={o.id}><td>{o.cliente}{o.telefono && <small className="sub">{o.telefono}</small>}</td><td>{o.descripcion}<small className="sub">{o.expediente}, para {o.beneficiario}</small></td>
                <td><Link to={`/admin/ventas/${o.ventaId}`}>{o.venta}</Link></td><td className="num">{o.saldo > 0 ? money(o.saldo) : "Pagado"}</td><td><EstadoBadge estado={o.estado} /></td>
                <td className="acts">{SIGUIENTE[o.estado] && <Button variant="success-soft" onClick={() => avanzar(o)}>{SIGUIENTE[o.estado][1]}</Button>}
                  {SIGUIENTE[o.estado] && <Button variant="danger-soft" onClick={() => cancelar(o)}>Cancelar orden</Button>}</td></tr>))}</tbody></table></div>))}
      </> : <>
        {gar.error && <ErrorBox error={gar.error} onRetry={gar.reload} />}
        {gar.loading && <Skeleton />}
        {gar.data && (gar.data.length === 0 ? <Empty title="Aún no hay garantías" /> : (
          <table className="table"><thead><tr><th>Cliente</th><th>Expediente</th><th>Vigencia</th><th>Estado</th><th className="r">Reclamos</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{gar.data.map((g) => <tr key={g.id}><td>{g.cliente}</td><td>{g.expediente}</td><td>{fmtDate(g.fechaInicio)} al {fmtDate(g.fechaFin)}</td><td><EstadoBadge estado={g.estado} /></td><td className="r num">{g.reclamos}</td>
              <td><Button variant="ghost" onClick={() => setRec(g)}>Reclamos</Button></td></tr>)}</tbody></table>))}
      </>}
      </>}
      {rec && <Reclamos g={rec} onClose={() => { setRec(null); gar.reload(); }} />}
    </>
  );
}
