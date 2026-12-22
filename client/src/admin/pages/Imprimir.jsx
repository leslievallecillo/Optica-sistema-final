import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi, useTitle } from "../../lib/hooks.js";
import { useNegocio, LOGO_BASE } from "../../lib/store.js";
import { fmtDate, money } from "../../lib/format.js";
import { ErrorBox, Skeleton } from "../ui.jsx";

const FORMATOS = [
  ["recibo", "Recibo", "Ticket angosto para impresora térmica"],
  ["factura", "Factura", "Hoja carta con datos del cliente"],
  ["proforma", "Proforma", "Cotización sin cobro, vale 15 días"],
  ["abono", "Comprobante de pago", "Constancia de lo pagado y lo que falta"],
];
const IVA = 0.15;   // Informativo: el precio ya incluye IVA. Confirmar con el contador de la óptica.
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function Imprimir() {
  const { id } = useParams();
  const { data: v, error, loading } = useApi(`/admin/ventas/${id}`);
  const n = useNegocio();
  const [formato, setFormato] = useState("recibo");
  useTitle(v ? `${v.numero} — imprimir` : "Imprimir");
  if (loading && !v) return <Skeleton />;
  if (error) return <ErrorBox error={error} />;
  const pagos = v.pagos.filter((p) => !p.anulado);
  const base = r2(v.total / (1 + IVA)); const iva = r2(v.total - base);
  const ultimo = pagos[pagos.length - 1];
  const titulo = { recibo: "RECIBO", factura: "FACTURA", proforma: "PROFORMA", abono: "COMPROBANTE DE PAGO" }[formato];
  return (
    <>
      <div className="print-ctl no-print">
        <div>
          <h1>Imprimir {v.numero}</h1>
          <p className="muted">Elija el tipo de documento y presione Imprimir.</p>
        </div>
        <div className="print-ctl__tabs" role="radiogroup" aria-label="Tipo de documento">
          {FORMATOS.map(([k, l, d]) => (
            <button key={k} type="button" role="radio" aria-checked={formato === k} className={`ptab ${formato === k ? "is-on" : ""}`} onClick={() => setFormato(k)}>
              <strong>{l}</strong><small>{d}</small>
            </button>))}
        </div>
        <div className="print-ctl__go">
          <button type="button" className="abtn abtn--primary" onClick={() => window.print()}>Imprimir</button>
          <Link className="abtn abtn--ghost" to={`/admin/ventas/${id}`}>Volver a la venta</Link>
        </div>
      </div>

      <article className={`doc doc--${formato}`} aria-label={titulo}>
        <header className="doc__head">
          <img src={n?.logoUrl || LOGO_BASE} alt="" className="doc__logo" />
          <div>
            <h2>{n?.business_name ?? "Óptica 2020"}</h2>
            {n?.address && <p>{n.address}</p>}
            <p>{[n?.phone && `Tel. ${n.phone}`, n?.email].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="doc__title"><strong>{titulo}</strong><span>{formato === "factura" && v.numeroDocumento ? `N.º ${v.numeroDocumento}` : v.numero}</span><span>{fmtDate(v.fecha)}</span></div>
        </header>

        <section className="doc__cli">
          <p><strong>Cliente:</strong> {v.cliente}{v.empresa ? ` (${v.empresa})` : ""}</p>
          {(formato === "factura" || formato === "proforma") && <>
            {v.documentoCliente && <p><strong>Cédula / RUC:</strong> {v.documentoCliente}</p>}
            {v.direccionCliente && <p><strong>Dirección:</strong> {v.direccionCliente}</p>}
            {v.telefono && <p><strong>Teléfono:</strong> {v.telefono}</p>}
          </>}
        </section>

        {formato !== "abono" && (
          <table className="doc__table">
            <thead><tr><th>Descripción</th><th>Cant.</th><th>Precio</th><th>Importe</th></tr></thead>
            <tbody>{v.items.map((i) => (
              <tr key={i.id}><td>{i.descripcion}{i.detalle?.medidas && formato !== "recibo" && <small>OD {i.detalle.medidas.od}. OI {i.detalle.medidas.oi}.</small>}</td>
                <td>{i.cantidad}</td><td>{money(i.precioUnitario)}</td><td>{money(i.subtotal)}</td></tr>))}</tbody>
          </table>
        )}

        <dl className="doc__tot">
          {formato !== "abono" && <>
            <div><dt>Subtotal</dt><dd>{money(v.subtotal)}</dd></div>
            {v.descuento > 0 && <div><dt>Descuento</dt><dd>- {money(v.descuento)}</dd></div>}
            {formato === "factura" && <div><dt>IVA {IVA * 100} % incluido</dt><dd>{money(iva)}</dd></div>}
          </>}
          <div className="doc__big"><dt>Total</dt><dd>{money(v.total)}</dd></div>
          {formato !== "proforma" && <>
            <div><dt>Pagado</dt><dd>{money(v.pagado)}</dd></div>
            <div className="doc__big"><dt>Restante</dt><dd>{money(v.saldo)}</dd></div>
            {formato === "abono" && ultimo && <>
              <div><dt>Último pago ({fmtDate(ultimo.fecha)})</dt><dd>{money(ultimo.monto)}</dd></div>
              {ultimo.recibido != null && <div><dt>Efectivo recibido</dt><dd>{money(ultimo.recibido)}</dd></div>}
              {ultimo.vuelto > 0 && <div><dt>Vuelto entregado</dt><dd>{money(ultimo.vuelto)}</dd></div>}
            </>}
          </>}
        </dl>

        {formato === "abono" && pagos.length > 0 && (
          <table className="doc__table">
            <thead><tr><th>Fecha</th><th>Detalle</th><th>Forma</th><th>Monto</th></tr></thead>
            <tbody>{pagos.map((p) => <tr key={p.id}><td>{fmtDate(p.fecha)}</td><td>{p.esAdelanto ? "Adelanto" : "Abono"}</td><td>{p.tipoPago ?? ""}</td><td>{money(p.monto)}</td></tr>)}</tbody>
          </table>
        )}

        {formato === "proforma" && <p className="doc__nota">Precios válidos por 15 días. Esta proforma no es una factura ni un comprobante de pago.</p>}
        {v.saldo > 0 && formato !== "proforma" && <p className="doc__nota">Saldo pendiente de {money(v.saldo)}. Los lentes se entregan al cancelar el total.</p>}
        <footer className="doc__foot"><p>Atendió: {v.vendedor ?? "—"}</p><p>¡Gracias por su compra!</p></footer>
      </article>
    </>
  );
}
