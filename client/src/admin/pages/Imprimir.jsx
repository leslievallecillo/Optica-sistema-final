import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi, useTitle } from "../../lib/hooks.js";
import { useNegocio, LOGO_BASE } from "../../lib/store.js";
import { fmtDate, money } from "../../lib/format.js";
import { enLetras } from "../../lib/letras.js";
import { ErrorBox, Skeleton } from "../ui.jsx";
import "../imprimir.css";
import { Cliente, Membrete, Pie } from "../Papel.jsx";

const GRUPOS = [
  ["Tickets (impresora térmica)", [
    ["venta", "Ticket de venta", "Detalle y total para el cliente"],
    ["retiro", "Ticket de retiro", "Contraseña para recoger los lentes"],
    ["taller", "Ticket de laboratorio", "Medidas para preparar el lente"],
  ]],
  ["Hojas (tamaño carta)", [
    ["factura", "Factura", "Con los datos del cliente"],
    ["recibo", "Recibo", "Constancia del dinero recibido"],
    ["proforma", "Proforma", "Precios sin cobro, vale 15 días"],
    ["abono", "Comprobante de pago", "Historial de abonos y saldo"],
  ]],
];
const TICKETS = ["venta", "retiro", "taller"];
// La óptica está en el régimen de cuota fija: sus documentos no desglosan IVA.

// "ESF -0.75 CIL 0.00 EJE 45°" → una celda por valor, como en las órdenes de laboratorio.
const ojo = (txt) => ["ESF", "CIL", "EJE", "ADD"].map((k) => String(txt ?? "").match(new RegExp(`${k}\\s*([^\\s]+)`, "i"))?.[1] ?? "—");
const TITULO = { factura: "Factura", recibo: "Recibo", proforma: "Proforma", abono: "Comprobante de pago" };

function Medidas({ items }) {
  return items.filter((i) => i.detalle?.medidas).map((i) => (
    <div key={i.id} className="tk__rx">
      <p><strong>{i.detalle.beneficiario}</strong><br />{i.detalle.numero}</p>
      <p>{[i.detalle.tipoLente, i.detalle.materiales?.join(" + "), i.detalle.tratamiento].filter(Boolean).join(", ")}</p>
      {i.detalle.montura && <p>Aro: <strong>{i.detalle.montura}</strong></p>}
      <table>
        <thead><tr><th>Ojo</th><th>ESF</th><th>CIL</th><th>EJE</th><th>ADD</th></tr></thead>
        <tbody>{[["OD", i.detalle.medidas.od], ["OI", i.detalle.medidas.oi]].map(([l, m]) => <tr key={l}><th>{l}</th>{ojo(m).map((x, k) => <td key={k}>{x}</td>)}</tr>)}</tbody>
      </table>
    </div>
  ));
}

function Ticket({ tipo, ancho, v, n, logo }) {
  const prometida = v.ordenes.find((o) => o.fechaEstimada)?.fechaEstimada;
  const lentes = v.items.filter((i) => i.tipo === "lente");
  return (
    <article className={`tk tk--${ancho}`}>
      <header>
        {tipo !== "taller" && <img src={logo} alt="" />}
        <h2>{n?.business_name ?? "Óptica 2020"}</h2>
        {n?.ruc && <p><strong>RUC: {n.ruc}</strong></p>}
        {tipo !== "taller" && <>{n?.address && <p>{n.address}</p>}{n?.phone && <p>Tel. {n.phone}</p>}</>}
      </header>
      <p className="tk__tipo">{{ venta: "TICKET DE VENTA", retiro: "RETIRO DE LENTES", taller: "ORDEN DE LABORATORIO" }[tipo]}</p>
      <p className="tk__num">{v.numero}</p>
      <dl className="tk__datos">
        <dt>Fecha</dt><dd>{fmtDate(v.fecha)}</dd>
        <dt>Cliente</dt><dd>{v.cliente}</dd>
        {v.telefono && <><dt>Teléfono</dt><dd>{v.telefono}</dd></>}
        {prometida && <><dt>Entrega</dt><dd><strong>{fmtDate(prometida)}</strong></dd></>}
      </dl>
      <hr />

      {tipo === "venta" && <>
        <ul className="tk__items">{v.items.map((i) => (
          <li key={i.id}><span>{i.descripcion}</span><span>{i.cantidad} × {money(i.precioUnitario)}</span><strong>{money(i.subtotal)}</strong></li>))}</ul>
        <hr />
        <dl className="tk__tot">
          {v.descuento > 0 && <><dt>Subtotal</dt><dd>{money(v.subtotal)}</dd><dt>Descuento</dt><dd>- {money(v.descuento)}</dd></>}
          <dt>Pagado</dt><dd>{money(v.pagado)}</dd>
          <dt>Saldo</dt><dd>{money(v.saldo)}</dd>
        </dl>
        <p className="tk__total"><span>TOTAL</span><strong>{money(v.total)}</strong></p>
        <hr />
        <p className="tk__pie">Atendió: {v.vendedor ?? "—"}<br />¡Gracias por preferirnos!<br />CUOTA FIJA</p>
      </>}

      {tipo === "retiro" && <>
        {lentes.length === 0 ? <p>Esta venta no tiene lentes por fabricar.</p> : <ul className="tk__items">{lentes.map((i) => <li key={i.id}><span>{i.descripcion}</span></li>)}</ul>}
        <p className={`tk__saldo${v.saldo > 0 ? " es-deuda" : ""}`}>{v.saldo > 0 ? <>Saldo al retirar<strong>{money(v.saldo)}</strong></> : <strong>PAGADO</strong>}</p>
        <hr />
        <p className="tk__pie">Presente este ticket para retirar sus lentes.<br />Consulte el avance en la sección “Mi pedido” de nuestra página con el número de arriba y su teléfono.</p>
      </>}

      {tipo === "taller" && <>
        {lentes.length === 0 ? <p>Esta venta no tiene lentes por fabricar.</p> : <Medidas items={lentes} />}
        {v.nota && <p>Nota: {v.nota}</p>}
        <p className="tk__firma">Recibido en laboratorio</p>
      </>}
    </article>
  );
}

function Hoja({ tipo, v, n, logo }) {
  const pagos = v.pagos.filter((p) => !p.anulado);
  const condicion = v.saldo <= 0 ? "Contado, cancelado" : v.pagado > 0 ? "Crédito con abono" : "Crédito";
  const numero = tipo === "factura" && v.numeroDocumento ? v.numeroDocumento : v.numero;
  const conItems = tipo === "factura" || tipo === "proforma";
  return (
    <article className={`hoja hoja--${tipo}`}>
      <Membrete titulo={TITULO[tipo]} numero={numero} fecha={v.fecha} />

      <div className="hoja__cuerpo">
        {v.estado === "anulada" && <p className="hoja__anulada">Anulada</p>}

        <Cliente titulo={tipo === "recibo" ? "Recibido de" : tipo === "proforma" ? "Preparado para" : tipo === "abono" ? "Cliente" : "Facturado a"} nombre={v.cliente}
          filas={[["Teléfono", v.telefono], ["Dirección", v.direccionCliente], ["Identificación", v.documentoCliente || "Consumidor final"], ["Empresa", v.empresa]]}
          extra={[["Vigencia", tipo === "proforma" ? "15 días" : ""], ["Atendió", v.vendedor], ["Venta", numero !== v.numero ? v.numero : ""]]} />

        {tipo === "recibo" && <>
          <div className="hoja__monto">
            <span>Recibimos la cantidad de:</span>
            <strong>{money(v.pagado)}</strong>
            <p>{enLetras(v.pagado)}</p>
          </div>
          <dl className="hoja__lineas">
            <dt>En concepto de</dt><dd>{v.saldo > 0 ? "Abono" : "Pago total"} de la venta {v.numero}: {v.items.map((i) => i.descripcion).join("; ")}</dd>
            <dt>Forma de pago</dt><dd>{[...new Set(pagos.map((p) => p.tipoPago).filter(Boolean))].join(", ") || "—"}</dd>
            <dt>Saldo pendiente</dt><dd><strong>{money(v.saldo)}</strong></dd>
          </dl>
        </>}

        {conItems && <>
          <table className="hoja__tabla">
            <thead><tr><th>Artículo</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead>
            <tbody>{v.items.map((i) => (
              <tr key={i.id}>
                <td><strong>{i.descripcion}</strong>{i.detalle?.medidas && <small>OD {i.detalle.medidas.od}  ·  OI {i.detalle.medidas.oi}</small>}</td>
                <td>{i.cantidad}</td><td>{money(i.precioUnitario)}</td><td>{money(i.subtotal)}</td></tr>))}</tbody>
          </table>
          <div className="hoja__resumen">
            <div className="hoja__son">
              <p><b>Son:</b> {enLetras(v.total)}</p>
              {v.saldo > 0 && tipo === "factura" && <p className="hoja__aviso">Los lentes se entregan al cancelar el total.</p>}
              {tipo === "proforma" && <p className="hoja__aviso">Esta proforma no es una factura ni un comprobante de pago.</p>}
            </div>
            <div>
              <dl className="hoja__tot">
                <dt>Subtotal</dt><dd>{money(v.subtotal)}</dd>
                {v.descuento > 0 && <><dt>Descuento</dt><dd>- {money(v.descuento)}</dd></>}
              </dl>
              <p className="hoja__total"><span>Total</span><strong>{money(v.total)}</strong></p>
              {tipo === "factura" && v.saldo > 0 && <dl className="hoja__tot">
                <dt>Pagado</dt><dd>{money(v.pagado)}</dd><dt className="es-saldo">Saldo pendiente</dt><dd className="es-saldo">{money(v.saldo)}</dd>
              </dl>}
            </div>
          </div>
        </>}

        {tipo === "abono" && <>
          <table className="hoja__tabla hoja__cifras">
            <thead><tr><th>Total de la compra</th><th>Pagado a la fecha</th><th>Saldo pendiente</th></tr></thead>
            <tbody><tr><td>{money(v.total)}</td><td>{money(v.pagado)}</td><td><strong>{money(v.saldo)}</strong></td></tr></tbody>
          </table>
          <table className="hoja__tabla">
            <thead><tr><th>Fecha</th><th>Detalle</th><th>Forma de pago</th><th>Monto</th></tr></thead>
            <tbody>{pagos.length === 0 ? <tr><td colSpan="4">Todavía no hay pagos registrados.</td></tr> : pagos.map((p) => (
              <tr key={p.id}><td>{fmtDate(p.fecha)}</td><td><strong>{p.esAdelanto ? "Adelanto" : "Abono"}</strong>{p.vuelto > 0 && <small>Recibido {money(p.recibido)}, vuelto {money(p.vuelto)}</small>}</td><td>{p.tipoPago ?? "—"}</td><td>{money(p.monto)}</td></tr>))}</tbody>
          </table>
          {v.saldo > 0 && <p className="hoja__aviso">Los lentes se entregan al cancelar el total.</p>}
        </>}

        <div className="hoja__firmas"><span>{tipo === "proforma" ? "Aceptado por el cliente" : "Recibí conforme"}</span><span>Entregué conforme</span></div>
        <p className="hoja__gracias">Gracias por preferirnos. Régimen de CUOTA FIJA.</p>
      </div>

      <Pie n={n} titulo="Información de pago" filas={[["Forma de pago", [...new Set(pagos.map((p) => p.tipoPago).filter(Boolean))].join(", ")], ["Condición", tipo === "proforma" ? "" : condicion], ["Comprobante", tipo === "proforma" ? "Sin valor de pago" : ""]]} />
    </article>
  );
}

export default function Imprimir() {
  const { id } = useParams();
  const { data: v, error, loading } = useApi(`/admin/ventas/${id}`);
  const n = useNegocio();
  const [formato, setFormato] = useState("venta");
  const [ancho, setAncho] = useState("80");
  useTitle(v ? `${v.numero} — imprimir` : "Imprimir");
  // La hoja carta se dibuja a su tamaño real y se reduce entera si no cabe en la pantalla.
  const [vista, setVista] = useState(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    if (!vista) return;
    const medir = new ResizeObserver(([e]) => setEscala(Math.min(1, e.contentRect.width / 816)));
    medir.observe(vista);
    return () => medir.disconnect();
  }, [vista]);
  if (loading && !v) return <Skeleton />;
  if (error) return <ErrorBox error={error} />;
  const esTicket = TICKETS.includes(formato);
  const logo = n?.logoUrl || LOGO_BASE;
  return (
    <>
      {/* El tamaño del papel cambia según lo que se vaya a imprimir. */}
      <style>{esTicket ? `@page { size: ${ancho}mm 297mm; margin: 3mm; }` : "@page { size: letter; margin: 10mm; }"}</style>
      <div className="imp__titulo no-print">
        <h1>Imprimir {v.numero}</h1>
        <p className="muted">Elige el documento; a la derecha ves cómo saldrá.</p>
      </div>
      <div className="imp">
        <aside className="imp__menu no-print">
          {GRUPOS.map(([grupo, lista]) => (
            <div key={grupo} role="radiogroup" aria-label={grupo}>
              <h2>{grupo}</h2>
              {lista.map(([k, l, d]) => (
                <button key={k} type="button" role="radio" aria-checked={formato === k} className="imp__op" onClick={() => setFormato(k)}>
                  <strong>{l}</strong><small>{d}</small>
                </button>))}
            </div>))}
          {esTicket && <label className="imp__ancho">Ancho del papel
            <select value={ancho} onChange={(e) => setAncho(e.target.value)}><option value="80">80 mm</option><option value="58">58 mm</option></select></label>}
          <button type="button" className="abtn abtn--primary" onClick={() => window.print()}>Imprimir</button>
          <Link className="abtn abtn--ghost" to={`/admin/ventas/${id}`}>Volver a la venta</Link>
        </aside>
        <div className="imp__vista" ref={setVista} style={{ "--escala": escala }}>
          {esTicket ? <Ticket tipo={formato} ancho={ancho} v={v} n={n} logo={logo} /> : <Hoja tipo={formato} v={v} n={n} logo={logo} />}
        </div>
      </div>
    </>
  );
}
