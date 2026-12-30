import { useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { useNegocio } from "../../lib/store.js";
import { Cliente, Pie, Membrete, useEscala } from "../Papel.jsx";
import { enLetras } from "../../lib/letras.js";
import { fmtDate, money } from "../../lib/format.js";
import { Badge, Button, ErrorBox, PageHead, Skeleton, useToast } from "../ui.jsx";
import { enlaceWhatsApp } from "../../lib/whatsapp.js";
import BotonCorreo from "../BotonCorreo.jsx";
import { ESTADO_COT } from "./Cotizaciones.jsx";
import { confirmar } from "../Alertas.jsx";
import "../imprimir.css";
import { msgCotizacion, sinNegrita } from "../mensajes.js";


export default function CotizacionDetalle() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast();
  const { data: q, error, loading, reload } = useApi(`/admin/cotizaciones/${id}`);
  const cat = useApi("/admin/catalogos");
  const n = useNegocio();
  const [vista, escala] = useEscala();
  useTitle(q ? `Cotización ${q.numero}` : "Cotización");
  // Desde la lista, "Imprimir" abre la cotización y lanza la impresión en cuanto está completa.
  const [params, setParams] = useSearchParams();
  const imprimir = params.get("imprimir") === "1" && q && cat.data && n;
  useEffect(() => {
    if (!imprimir) return;
    const t = setTimeout(() => { setParams({}, { replace: true }); window.print(); }, 400);
    return () => clearTimeout(t);
  }, [imprimir]); // eslint-disable-line
  if (loading && !q) return <Skeleton />;
  if (error) return <ErrorBox error={error} />;
  const garantia = cat.data?.config.garantia_meses || "6";
  const conLente = q.items.some((i) => i.tipo === "lente");
  const negocio = n?.business_name ?? "Óptica 2020";
  const texto = msgCotizacion(q, negocio, fmtDate(q.validaHasta));
  const wa = enlaceWhatsApp(q.telefono, texto);

  async function anular() {
    if (!(await confirmar(`¿Anular la cotización ${q.numero}?`))) return;
    try { await api(`/admin/cotizaciones/${q.id}/anular`, { method: "POST", body: {} }); toast("Cotización anulada"); reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const [tono, etiqueta] = ESTADO_COT[q.estado];
  return (
    <>
      <div className="no-print">
        <PageHead title={q.numero} sub={`${q.cliente}. Emitida el ${fmtDate(q.fecha)}.`}>
          <Badge tone={tono}>{etiqueta}</Badge>
          <Button onClick={() => window.print()}>Imprimir o guardar PDF</Button>
          {q.clienteId && q.estado !== "anulada" && <BotonCorreo de="cotizacion" id={q.id} cliente={q.cliente} asunto={`Su cotización ${q.numero}, ${negocio}`} mensaje={sinNegrita(texto)} />}
          {wa && q.estado !== "anulada" && <a className="abtn abtn--success" href={wa} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>}
          {q.estado === "vigente" && <Button variant="ghost" onClick={() => nav(`/admin/ventas/nueva?cotizacion=${q.id}`)}>Convertir en venta</Button>}
          {["vigente", "vencida"].includes(q.estado) && <><Link className="abtn abtn--ghost" to={`/admin/cotizaciones/${q.id}/editar`}>Modificar</Link>
            <Button variant="ghost" onClick={anular}>Anular</Button></>}
          {q.estado === "anulada" && <Button variant="success-soft" onClick={async () => { try { await api(`/admin/cotizaciones/${q.id}/activar`, { method: "POST", body: {} }); toast("Cotización activada"); reload(); } catch (x) { toast(x.message, "bad"); } }}>Activar</Button>}
          {q.ventaId && <Link className="abtn abtn--ghost" to={`/admin/ventas/${q.ventaId}`}>Ver la venta</Link>}
          <Link className="abtn abtn--ghost" to="/admin/cotizaciones">Volver</Link>
        </PageHead>
      </div>

      <div className="imp__vista" ref={vista} style={escala}>
        <article className="hoja hoja--cotizacion" aria-label={`Cotización ${q.numero}`}>
          <Membrete titulo="Cotización" numero={q.numero} fecha={q.fecha} />
          <div className="hoja__cuerpo">
            {q.estado === "anulada" && <p className="hoja__anulada">Anulada</p>}
            <Cliente titulo="Cotizado a" nombre={q.cliente} filas={[["Teléfono", q.telefono]]}
              extra={[["Válida hasta", fmtDate(q.validaHasta)], ["Atendió", q.vendedor]]} />
            <table className="hoja__tabla">
              <thead><tr><th>Artículo</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead>
              <tbody>{q.items.map((i, k) => (
                <tr key={k}>
                  <td><strong>{i.descripcion}</strong>{i.detalle && <small>{i.detalle}</small>}{i.medidas && <small>OD {i.medidas.od}  |  OI {i.medidas.oi}</small>}</td>
                  <td>{i.cantidad}</td><td>{money(i.precio)}</td><td>{money(i.subtotal)}</td></tr>))}</tbody>
            </table>
            <div className="hoja__resumen">
              <div className="hoja__son">
                <p><b>Son:</b> {enLetras(q.total)}</p>
                <p><b>Condiciones</b></p>
                <ul>
                  {conLente && <li>Los lentes se fabrican según el examen de la vista; el precio puede cambiar si la graduación requiere otro material.</li>}
                  {conLente && <li>Lentes con {garantia} meses de garantía a partir de la entrega.</li>}
                  <li>Este documento no es una factura ni reserva las existencias.</li>
                </ul>
                {q.nota && <p><b>Nota:</b> {q.nota}</p>}
              </div>
              <div>
                <dl className="hoja__tot">
                  <dt>Subtotal</dt><dd>{money(q.subtotal)}</dd>
                  {q.descuento > 0 && <><dt>Descuento ({q.descuentoPct} %)</dt><dd>- {money(q.descuento)}</dd></>}
                </dl>
                <p className="hoja__total"><span>Total</span><strong>{money(q.total)}</strong></p>
              </div>
            </div>
            <div className="hoja__firmas"><span>Firma de la óptica</span><span>Aceptado por el cliente</span></div>
          </div>
          <Pie n={n} />
        </article>
        <style>{"@media print { @page { size: letter; margin: 10mm; } }"}</style>
      </div>
    </>
  );
}
