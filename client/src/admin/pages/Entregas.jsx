import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, todayISO } from "../../lib/format.js";
import { enlaceWhatsApp } from "../../lib/whatsapp.js";
import { Badge, Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Skeleton, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";
import { Buscar, useFiltro } from "../Buscar.jsx";
import { confirmar } from "../Alertas.jsx";
import CambioReclamo, { RECLAMO } from "../Reclamo.jsx";
import BotonCorreo from "../BotonCorreo.jsx";
import { Acciones, useAccion } from "../Acciones.jsx";
import { msgEntrega, sinNegrita } from "../mensajes.js";
import { useNegocio } from "../../lib/store.js";

const SIGUIENTE = { taller: ["solicitado", "Marcar solicitado"], solicitado: ["en_proceso", "Marcar en proceso"], en_proceso: ["terminado", "Marcar terminado"], terminado: ["entregado", "Entregar al cliente"] };
// Atrasada: pasó la fecha prometida y los lentes todavía no están listos.
const atrasada = (o) => o.fechaEstimada && !["terminado", "entregado", "cancelado"].includes(o.estado) && o.fechaEstimada.slice(0, 10) < todayISO();
// Aviso según cómo va la orden; solo para las que siguen en curso.
const aviso = (o, negocio) => (SIGUIENTE[o.estado] ? msgEntrega(o, negocio) : "");
const ESTADOS = [["activas", "En curso"], ["taller", "En taller"], ["solicitado", "Solicitados"], ["en_proceso", "En proceso"], ["terminado", "Terminados"], ["entregado", "Entregados"], ["cancelado", "Cancelados"]];

function AccionReclamo({ r, accion }) {
  return <td className="acts"><Acciones anulado={r.anulado}
    onAnular={() => accion(`/admin/entregas/reclamos/${r.id}/anular`, { pregunta: "¿Anular este reclamo?", hecho: "Reclamo anulado" })}
    onActivar={() => accion(`/admin/entregas/reclamos/${r.id}/activar`, { hecho: "Reclamo activado" })} /></td>;
}

function Reclamos({ g, onClose }) {
  const toast = useToast();
  const { data, reload } = useApi(`/admin/entregas/garantias/${g.id}/reclamos`);
  const [motivo, setMotivo] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const accion = useAccion(reload);
  async function crear(e) {
    e.preventDefault(); setMsg(""); setBusy(true);
    try { await api(`/admin/entregas/garantias/${g.id}/reclamos`, { method: "POST", body: { motivo } }); setMotivo(""); toast("Reclamo registrado correctamente"); reload(); } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  return (
    <Modal title={`Reclamos de ${g.cliente}`} onClose={onClose} wide>
      <form className="form-a" onSubmit={crear}>
        <Field label="Nuevo reclamo" error={msg}><input value={motivo} onChange={(e) => setMotivo(maskTexto(e.target.value))} placeholder="Describe el problema" required minLength={5} maxLength={500} /></Field>
        <div><Button type="submit" busy={busy}>Registrar reclamo</Button></div>
      </form>
      {data?.length === 0 ? <p className="muted">Sin reclamos.</p> : (
        <div className="scroll-x"><table className="table"><thead><tr><th>Fecha</th><th>Motivo</th><th>Solución</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data?.map((r) => <tr key={r.id}><td>{fmtDate(r.fecha)}</td><td>{r.motivo}</td><CambioReclamo reclamo={r} onSaved={reload} /><AccionReclamo r={r} accion={accion} /></tr>)}</tbody></table></div>)}
    </Modal>
  );
}

const TITULOS = { entregas: ["Entregas", "Cada lente vendido pasa por taller hasta entregarse. La garantía empieza al entregar."], garantias: ["Garantías", "Vigencia de cada lente entregado y sus reclamos."], reclamos: ["Reclamos", "Reclamos de garantía de todos los clientes."] };

function ListaReclamos() {
  const [estado, setEstado] = useState("");
  const { data, error, loading, reload } = useApi(`/admin/entregas/reclamos${estado ? `?estado=${estado}` : ""}`);
  const accion = useAccion(reload);
  const fil = useFiltro(data, (r) => [r.cliente, r.venta, r.expediente, r.motivo, r.solucion, RECLAMO[r.estado]]);
  return (
    <>
      <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /><Field label="Estado"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos</option>{Object.entries(RECLAMO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay reclamos" /> : (
        <div className="scroll-x"><table className="table"><thead><tr><th>Fecha</th><th>Cliente</th><th>Expediente</th><th>Motivo</th><th>Solución</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{fil.visibles.map((r) => <tr key={r.id}><td>{fmtDate(r.fecha)}</td><td>{r.cliente}<small className="sub">{r.venta}</small></td><td>{r.expediente}</td><td>{r.motivo}</td>
            <CambioReclamo reclamo={r} onSaved={reload} /><AccionReclamo r={r} accion={accion} /></tr>)}</tbody></table></div>))}
    </>
  );
}

export default function Entregas({ vista = "entregas" }) {
  useTitle(TITULOS[vista][0]);
  const toast = useToast();
  const [sp] = useSearchParams();
  const [tab, setTab] = useState(() => ESTADOS.some(([v]) => v === sp.get("estado")) ? sp.get("estado") : "activas");
  const [rec, setRec] = useState(null);
  const negocio = useNegocio()?.business_name;
  const ord = useApi(vista === "entregas" ? `/admin/entregas?estado=${tab}` : null);
  const gar = useApi(vista === "garantias" ? "/admin/entregas/garantias" : null);
  const filO = useFiltro(ord.data, (o) => [o.cliente, o.telefono, o.descripcion, o.venta, o.expediente, o.beneficiario]);
  const filG = useFiltro(gar.data, (g) => [g.cliente, g.expediente, g.estado]);
  const accion = useAccion(() => { ord.reload(); gar.reload(); });
  const [vence, setVence] = useState(null);
  async function guardarVence(e) {
    e.preventDefault();
    if (await accion(`/admin/entregas/garantias/${vence.id}`, { metodo: "PATCH", cuerpo: { fechaFin: vence.fecha }, hecho: "Garantía actualizada" })) setVence(null);
  }
  async function avanzar(o) {
    const [estado] = SIGUIENTE[o.estado];
    if (estado === "entregado" && !(await confirmar(`¿Entregar los lentes a ${o.cliente}? Se iniciará la garantía.`))) return;
    try { await api(`/admin/entregas/${o.id}`, { method: "PATCH", body: { estado } }); toast("Actualizado correctamente"); ord.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  async function prometer(o, fechaEstimada) {
    if (!fechaEstimada || fechaEstimada === o.fechaEstimada?.slice(0, 10)) return;
    try { await api(`/admin/entregas/${o.id}`, { method: "PATCH", body: { fechaEstimada } }); toast("Fecha de entrega guardada"); ord.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  async function cancelar(o) {
    if (!(await confirmar("¿Anular esta orden de lente?"))) return;
    try { await api(`/admin/entregas/${o.id}`, { method: "PATCH", body: { estado: "cancelado" } }); toast("Orden anulada correctamente"); ord.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  return (
    <>
      <PageHead title={TITULOS[vista][0]} sub={TITULOS[vista][1]} />
      {vista === "reclamos" ? <ListaReclamos /> : <>
      {vista === "entregas" && <div className="tabs-a" role="tablist" aria-label="Vista">
        {ESTADOS.map(([v, l]) => <button key={v} role="tab" type="button" aria-selected={tab === v} onClick={() => setTab(v)}>{l}{ord.meta?.conteo?.[v] ? ` (${ord.meta.conteo[v]})` : ""}</button>)}
      </div>}
      {vista === "entregas" ? <>
        <div className="toolbar"><Buscar value={filO.texto} onChange={filO.setTexto} placeholder="Cliente, lente, venta o expediente" sugerencias={filO.sugerencias} /></div>
        {ord.error && <ErrorBox error={ord.error} onRetry={ord.reload} />}
        {ord.loading && <Skeleton />}
        {ord.data && (ord.data.length === 0 ? <Empty title="No hay órdenes en este estado"><Link to="/admin/ventas/nueva" className="abtn abtn--primary">Registrar una venta</Link></Empty> : (
          <div className="scroll-x"><table className="table"><thead><tr><th>Cliente</th><th>Lente</th><th>Venta</th><th>Saldo</th><th>Entrega prometida</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{filO.visibles.map((o) => (
              <tr key={o.id}><td>{o.cliente}{o.telefono && <small className="sub">{o.telefono}</small>}</td><td>{o.descripcion}<small className="sub">{o.expediente}, para {o.beneficiario}</small></td>
                <td><Link to={`/admin/ventas/${o.ventaId}`}>{o.venta}</Link></td><td className="num">{o.saldo > 0 ? money(o.saldo) : "Pagado"}</td><td>{SIGUIENTE[o.estado]
                  ? <input type="date" key={o.fechaEstimada ?? ""} aria-label={`Entrega prometida para ${o.cliente}`} defaultValue={o.fechaEstimada?.slice(0, 10) ?? ""} onBlur={(e) => prometer(o, e.target.value)} />
                  : fmtDate(o.fechaEstimada)}
                  {atrasada(o) && <small className="sub"><Badge tone="bad">Atrasada</Badge></small>}</td>
                <td><EstadoBadge estado={o.estado} /></td>
                <td className="acts acts--wrap">{SIGUIENTE[o.estado] && <BotonCorreo de="orden" id={o.id} cliente={o.cliente} asunto="Sus lentes, Óptica 2020" mensaje={sinNegrita(aviso(o, negocio))}>Correo</BotonCorreo>}{enlaceWhatsApp(o.telefono, aviso(o, negocio)) && SIGUIENTE[o.estado] && <a className="abtn abtn--ghost" href={enlaceWhatsApp(o.telefono, aviso(o, negocio))} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                  {SIGUIENTE[o.estado] && <Button variant="success-soft" onClick={() => avanzar(o)}>{SIGUIENTE[o.estado][1]}</Button>}
                  {SIGUIENTE[o.estado] && <Button variant="danger-soft" onClick={() => cancelar(o)}>Anular</Button>}
                  {o.estado === "cancelado" && <Button variant="success-soft" onClick={() => accion(`/admin/entregas/${o.id}/activar`, { hecho: "Orden activada" })}>Activar</Button>}</td></tr>))}</tbody></table></div>))}
      </> : <>
        <div className="toolbar"><Buscar value={filG.texto} onChange={filG.setTexto} sugerencias={filG.sugerencias} /></div>
        {gar.error && <ErrorBox error={gar.error} onRetry={gar.reload} />}
        {gar.loading && <Skeleton />}
        {gar.data && (gar.data.length === 0 ? <Empty title="Aún no hay garantías" /> : (
          <div className="scroll-x"><table className="table"><thead><tr><th>Cliente</th><th>Expediente</th><th>Vigencia</th><th>Estado</th><th className="r">Reclamos</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{filG.visibles.map((g) => <tr key={g.id}><td>{g.cliente}</td><td>{g.expediente}</td><td>{fmtDate(g.fechaInicio)} al {fmtDate(g.fechaFin)}</td><td><EstadoBadge estado={g.estado} /></td><td className="r num">{g.reclamos}</td>
              <td className="acts"><Button variant="ghost" onClick={() => setRec(g)}>Reclamos</Button><Acciones anulado={g.estado === "anulada"}
                onEditar={() => setVence({ id: g.id, cliente: g.cliente, inicio: g.fechaInicio.slice(0, 10), fecha: g.fechaFin.slice(0, 10) })}
                onAnular={() => accion(`/admin/entregas/garantias/${g.id}`, { metodo: "PATCH", cuerpo: { estado: "anulada" }, pregunta: `¿Anular la garantía de ${g.cliente}?`, hecho: "Garantía anulada" })}
                onActivar={() => accion(`/admin/entregas/garantias/${g.id}`, { metodo: "PATCH", cuerpo: { estado: "vigente" }, hecho: "Garantía activada" })} /></td></tr>)}</tbody></table></div>))}
      </>}
      </>}
      {vence && <Modal title={`Editar garantía de ${vence.cliente}`} onClose={() => setVence(null)}>
        <form className="form-a" onSubmit={guardarVence}>
          <Field label="Vence el"><input type="date" required min={vence.inicio} value={vence.fecha} onChange={(e) => setVence({ ...vence, fecha: e.target.value })} /></Field>
          <div className="form-a__foot"><Button type="submit">Guardar</Button><Button variant="ghost" onClick={() => setVence(null)}>Cancelar</Button></div>
        </form>
      </Modal>}
      {rec && <Reclamos g={rec} onClose={() => { setRec(null); gar.reload(); }} />}
    </>
  );
}
