import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money } from "../../lib/format.js";
import { Badge, Button, ErrorBox, EstadoBadge, Field, Modal, PageHead, Skeleton, useToast } from "../ui.jsx";
import { useAuth } from "../Auth.jsx";

const PAGO = { pendiente: ["warn", "Pendiente de pago"], parcial: ["warn", "Pago parcial"], pagada: ["ok", "Pagada"], anulada: ["bad", "Anulada"] };
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function VentaDetalle() {
  const { id } = useParams(); const toast = useToast(); const { user } = useAuth();
  const { data: v, error, loading, reload } = useApi(`/admin/ventas/${id}`);
  const cat = useApi("/admin/catalogos");
  const [modal, setModal] = useState(null);
  const [monto, setMonto] = useState(""); const [recibido, setRecibido] = useState(""); const [pagoId, setPagoId] = useState("");
  const [motivo, setMotivo] = useState(""); const [devolver, setDevolver] = useState(false);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useTitle(v?.numero ?? "Venta");
  if (loading && !v) return <Skeleton />;
  if (error) return <ErrorBox error={error} />;
  const esAdmin = ["administrador", "gerente"].includes(user.rol);
  const efectivo = cat.data?.tiposPago.find((p) => String(p.id) === pagoId)?.nombre?.toLowerCase().includes("efectivo");
  const vuelto = efectivo && Number(recibido) > 0 ? r2(Number(recibido) - Number(monto || 0)) : 0;

  function abrir(m) {
    setMsg(""); setModal(m);
    if (m === "pago") { setMonto(String(v.saldo)); setRecibido(""); setPagoId(String(cat.data?.tiposPago[0]?.id ?? "")); }
    if (m === "anular") { setMotivo(""); setDevolver(false); }
  }
  async function enviar(e) {
    e.preventDefault(); setBusy(true); setMsg("");
    try {
      if (modal === "pago") {
        const m = Number(monto);
        if (!(m > 0)) throw new Error("Escribe el monto que paga el cliente");
        if (m > v.saldo + 0.001) throw new Error(`El monto no puede ser mayor que el restante (${money(v.saldo)})`);
        if (efectivo && recibido !== "" && Number(recibido) < m) throw new Error("Lo recibido no puede ser menor que el monto");
        const r = await api(`/admin/ventas/${id}/pagos`, { method: "POST", body: { monto: m, tipoPagoId: pagoId ? Number(pagoId) : null, recibido: efectivo && recibido !== "" ? Number(recibido) : null } });
        toast(r.data.vuelto > 0 ? `Pago registrado. Vuelto: ${money(r.data.vuelto)}` : "Pago registrado");
      } else if (modal === "anular") {
        await api(`/admin/ventas/${id}/anular`, { method: "POST", body: { motivo, devolver } }); toast("Venta anulada");
      } else {
        await api(`/admin/ventas/${id}/reactivar`, { method: "POST", body: {} }); toast("Venta reactivada");
      }
      setModal(null); reload();
    } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  const [tono, etiqueta] = PAGO[v.estadoPago] ?? ["neutral", v.estado];
  const pagos = v.pagos.filter((p) => !p.anulado);
  return (
    <>
      <PageHead title={v.numero} sub={`${fmtDate(v.fecha)}. Atendió ${v.vendedor ?? "sin registro"}.`}>
        <Badge tone={tono}>{etiqueta}</Badge>
        {v.estado === "abierta" && <Button onClick={() => abrir("pago")}>Cobrar restante</Button>}
        <Link className="abtn abtn--ghost" to={`/admin/ventas/${id}/imprimir`}>Imprimir</Link>
        {esAdmin && v.estado !== "anulada" && <Button variant="ghost" onClick={() => abrir("anular")}>Anular venta</Button>}
        {esAdmin && v.estado === "anulada" && <Button variant="ghost" onClick={() => abrir("reactivar")}>Reactivar venta</Button>}
      </PageHead>

      {v.estado === "anulada" && <p className="notice notice--bad" role="status">Venta anulada{v.motivoAnulacion ? `: ${v.motivoAnulacion}` : ""}. Se devolvieron los productos al inventario y se cancelaron las órdenes de lentes. {esAdmin && "Puede reactivarla si fue un error."}</p>}
      {v.estado === "abierta" && <p className="notice" role="status"><strong>Falta cobrar {money(v.saldo)}</strong> de {money(v.total)}. Use “Cobrar restante” para registrar el pago y el vuelto.</p>}

      <div className="cols-2">
        <section className="panel"><h2>Cliente</h2><p><strong>{v.cliente}</strong></p>
          {v.empresa && <p className="muted">Empresa: {v.empresa}</p>}
          <p className="muted">{v.telefono ?? "Sin teléfono"}</p>
          {v.documento && <p className="muted">{v.documento}{v.numeroDocumento ? ` ${v.numeroDocumento}` : ""}</p>}</section>
        <section className="panel"><h2>Cobro</h2>
          <dl className="totals"><div><dt>Subtotal</dt><dd className="num">{money(v.subtotal)}</dd></div>
            {v.descuento > 0 && <div><dt>Descuento</dt><dd className="num">- {money(v.descuento)}</dd></div>}
            <div className="totals__total"><dt>Total</dt><dd className="num">{money(v.total)}</dd></div>
            <div><dt>Pagado</dt><dd className="num">{money(v.pagado)}</dd></div>
            <div className="totals__rest"><dt>Restante</dt><dd className="num">{money(v.saldo)}</dd></div></dl></section>
      </div>
      <section className="panel"><h2>Artículos</h2>
        <div className="scroll-x"><table className="table"><thead><tr><th>Descripción</th><th className="r">Cant.</th><th className="r">Precio</th><th className="r">Subtotal</th></tr></thead>
          <tbody>{v.items.map((i) => <tr key={i.id}><td>{i.descripcion}{i.detalle?.medidas && <small className="sub">OD {i.detalle.medidas.od}. OI {i.detalle.medidas.oi}. {i.detalle.numero}</small>}</td><td className="r">{i.cantidad}</td><td className="r num">{money(i.precioUnitario)}</td><td className="r num">{money(i.subtotal)}</td></tr>)}</tbody></table></div>
        {v.ordenes.length > 0 && <p className="muted">Lentes: <Link to="/admin/entregas">ver estado en Entregas</Link> ({v.ordenes.map((o) => o.estado.replace("_", " ")).join(", ")}).</p>}
      </section>
      <section className="panel"><h2>Pagos</h2>
        {pagos.length === 0 ? <p className="muted">Sin pagos registrados.</p> : (
          <div className="scroll-x"><table className="table"><thead><tr><th>Fecha</th><th>Tipo</th><th>Forma</th><th className="r">Monto</th><th className="r">Recibido</th><th className="r">Vuelto</th></tr></thead>
            <tbody>{pagos.map((p) => <tr key={p.id}><td>{fmtDate(p.fecha)}</td><td>{p.esAdelanto ? "Adelanto" : "Abono"}</td><td>{p.tipoPago ?? ""}</td><td className="r num">{money(p.monto)}</td>
              <td className="r num">{p.recibido != null ? money(p.recibido) : ""}</td><td className="r num">{p.vuelto > 0 ? money(p.vuelto) : ""}</td></tr>)}</tbody></table></div>)}
      </section>

      {modal && (
        <Modal title={modal === "pago" ? "Cobrar restante" : modal === "anular" ? "Anular venta" : "Reactivar venta"} onClose={() => setModal(null)}>
          <form className="form-a" onSubmit={enviar} noValidate>
            {modal === "pago" && <>
              <p className="muted">Restante de la venta: <strong>{money(v.saldo)}</strong>. Si el cliente paga una parte, el resto queda pendiente.</p>
              <Field label="Monto que paga"><input type="number" inputMode="decimal" step="0.01" min="0.01" max={v.saldo} value={monto} onChange={(e) => setMonto(e.target.value)} required /></Field>
              <Field label="Forma de pago"><select value={pagoId} onChange={(e) => setPagoId(e.target.value)}>{cat.data?.tiposPago.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
              {efectivo && <>
                <Field label="Efectivo recibido" hint="Opcional. Sirve para calcular el vuelto."><input type="number" inputMode="decimal" step="0.01" min="0" value={recibido} onChange={(e) => setRecibido(e.target.value)} /></Field>
                {recibido !== "" && <p className={`vuelto ${vuelto < 0 ? "vuelto--bad" : ""}`} role="status">{vuelto < 0 ? `Faltan ${money(-vuelto)}` : `Vuelto para el cliente: ${money(vuelto)}`}</p>}
              </>}
            </>}
            {modal === "anular" && <>
              <p>Se devolverán los productos al inventario y se cancelarán las órdenes de lentes. <strong>Podrá reactivar la venta después</strong> si hace falta.</p>
              <Field label="Motivo"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} /></Field>
              {v.pagado > 0 && <label className="check"><input type="checkbox" checked={devolver} onChange={(e) => setDevolver(e.target.checked)} /> Devolver al cliente lo que ya pagó ({money(v.pagado)})</label>}
            </>}
            {modal === "reactivar" && <p>La venta vuelve a estar activa: se descuentan otra vez los productos del inventario y se reactivan las órdenes de lentes. Si el dinero se había devuelto, tendrá que registrar de nuevo los pagos.</p>}
            {msg && <p className="field__error" role="alert">{msg}</p>}
            <div className="form-a__foot"><Button type="submit" busy={busy} variant={modal === "anular" ? "danger" : modal === "pago" ? "success" : "primary"}>{modal === "anular" ? "Anular venta" : modal === "pago" ? "Registrar pago" : "Reactivar venta"}</Button><Button variant="ghost" onClick={() => setModal(null)}>Cancelar</Button></div>
          </form>
        </Modal>)}
    </>
  );
}
