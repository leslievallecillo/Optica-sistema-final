import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { money, prettyModel, todayISO } from "../../lib/format.js";
import { Button, Empty, Field, PageHead, Typeahead, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";
import Historial from "../Historial.jsx";

const redondeo = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function NuevaVenta() {
  useTitle("Nueva venta");
  const nav = useNavigate(); const toast = useToast(); const [sp] = useSearchParams();
  const cat = useApi("/admin/catalogos");
  const [cliente, setCliente] = useState(null);
  const [examenes, setExamenes] = useState([]);
  const [lineas, setLineas] = useState([]);     // {key, tipo, ...}
  const [adelanto, setAdelanto] = useState(""); const [recibido, setRecibido] = useState("");
  const [tipoPagoId, setTipoPagoId] = useState(""); const [docId, setDocId] = useState(""); const [nota, setNota] = useState("");
  const [fechaEntrega, setFechaEntrega] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [cot, setCot] = useState(null);   // cotización que se está convirtiendo en venta

  const elegirCliente = useCallback(async (c, auto = true) => {
    setCliente(c); setLineas((l) => (sp.get("cotizacion") ? l.filter((x) => x.tipo === "producto") : [])); setAdelanto(""); setRecibido("");
    const r = await api(`/admin/ventas/clientes/${c.id}/expedientes`).catch(() => ({ data: [] }));
    setExamenes(r.data);
    if (auto && r.data[0]) importar(r.data[0], true);   // trae lo que lleva el cliente según su expediente más reciente
    return r.data;
  }, []);
  // Si se llega desde un expediente (?clienteId=&expedienteId=) se importa automáticamente.
  useEffect(() => {
    const cid = sp.get("clienteId"); if (!cid) return;
    api(`/admin/clientes/${cid}`).then(async (r) => {
      const lista = await elegirCliente({ id: r.data.id, nombre: r.data.nombre, esAfiliada: r.data.esAfiliada, descuentoCorporativo: r.data.descuentoCorporativo }, false);
      const ex = lista.find((x) => String(x.expedienteId) === sp.get("expedienteId")); if (ex) importar(ex, true);
    }).catch(() => {});
  }, []); // eslint-disable-line
  // Desde una cotización (?cotizacion=): trae cliente, productos y el precio ofrecido.
  useEffect(() => {
    const qid = sp.get("cotizacion"); if (!qid) return;
    api(`/admin/cotizaciones/${qid}`).then(async ({ data: q }) => {
      if (q.estado !== "vigente") { toast(`La cotización ${q.numero} ya no está vigente`, "bad"); return; }
      setCot(q);
      let lista = [];
      if (q.clienteId) {
        const r = await api(`/admin/clientes/${q.clienteId}`);
        lista = await elegirCliente({ id: r.data.id, nombre: r.data.nombre, esAfiliada: r.data.esAfiliada, descuentoCorporativo: r.data.descuentoCorporativo }, false);
      }
      for (const i of q.items) {
        if (i.tipo === "lente") { const ex = lista.find((x) => x.expedienteId === i.expedienteId); if (ex) importar({ ...ex, precio: i.precio }, false); }
        else { const p = (await api(`/admin/inventario/productos/${i.productoId}`).catch(() => null))?.data; if (p && p.stock > 0) agregarProducto({ ...p, precioVenta: i.precio }, i.cantidad); }
      }
    }).catch((x) => toast(x.message, "bad"));
  }, []); // eslint-disable-line
  useEffect(() => { if (cat.data && !tipoPagoId) { setTipoPagoId(String(cat.data.tiposPago[0]?.id ?? "")); setDocId(String(cat.data.tiposDocumento[0]?.id ?? "")); } }, [cat.data]); // eslint-disable-line

  const buscarClientes = useCallback((q) => api(`/admin/clientes/buscar?q=${encodeURIComponent(q)}`).then((r) => r.data), []);
  const buscarProductos = useCallback((q) => api(`/admin/inventario/productos?q=${encodeURIComponent(q)}&conStock=1&limit=8`).then((r) => r.data), []);

  async function importar(ex, conMontura = true) {
    setLineas((l) => l.some((x) => x.expedienteId === ex.expedienteId) ? l : [...l, { key: `e${ex.expedienteId}`, tipo: "lente", expedienteId: ex.expedienteId, resumen: ex, descripcion: ex.descripcion, precio: ex.precio, cantidad: 1 }]);
    if (conMontura && ex.productoId) {
      const p = (await api(`/admin/inventario/productos/${ex.productoId}`).catch(() => null))?.data;
      if (p && p.stock > 0) agregarProducto(p);
    }
  }
  function agregarProducto(p, cantidad = 1) {
    setLineas((l) => l.some((x) => x.productoId === p.id) ? l : [...l, { key: `p${p.id}`, tipo: "producto", productoId: p.id, descripcion: `${prettyModel(p.modelo)}${p.color ? `, ${p.color}` : ""} (${p.codigo})`,
      precio: p.precioVenta ?? "", fijo: p.precioVenta != null, cantidad, stock: p.stock }]);
  }
  const cambiar = (key, patch) => setLineas((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const quitar = (key) => setLineas((l) => l.filter((x) => x.key !== key));

  const t = useMemo(() => {
    const subtotal = redondeo(lineas.reduce((s, l) => s + (Number(l.precio) || 0) * (Number(l.cantidad) || 0), 0));
    const pct = Math.max(cliente?.esAfiliada ? cliente.descuentoCorporativo || 0 : 0, cot?.descuentoPct ?? 0);
    const descuento = redondeo((subtotal * pct) / 100);
    const total = redondeo(subtotal - descuento);
    const adel = Math.min(Math.max(Number(adelanto) || 0, 0), total);
    return { subtotal, descuento, total, adel, restante: redondeo(total - adel) };
  }, [lineas, cliente, adelanto, cot]);
  const esEfectivo = cat.data?.tiposPago.find((p) => String(p.id) === tipoPagoId)?.nombre?.toLowerCase().includes("efectivo");
  const vuelto = esEfectivo && recibido !== "" ? redondeo(Number(recibido) - t.adel) : 0;
  const estadoPago = t.total <= 0 ? "" : t.adel >= t.total ? "Pagada completa" : t.adel > 0 ? "Pago parcial" : "Pendiente de pago";
  const pct = Number(cat.data?.config.porcentaje_adelanto || 50);

  async function guardar() {
    setMsg("");
    if (!cliente) return setMsg("Busca y elige al cliente");
    if (!lineas.length) return setMsg("Agrega al menos un artículo");
    const mal = lineas.find((l) => l.tipo === "producto" && !(Number(l.cantidad) >= 1 && Number(l.cantidad) <= l.stock));
    if (mal) return setMsg(`Revisa la cantidad de ${mal.descripcion}: hay ${mal.stock} en existencia`);
    if (Number(adelanto) > t.total) return setMsg("El adelanto no puede ser mayor que el total");
    if (Number(adelanto) < 0) return setMsg("El adelanto no puede ser negativo");
    if (esEfectivo && recibido !== "" && Number(recibido) < t.adel) return setMsg("Lo recibido no puede ser menor que el adelanto");
    setBusy(true);
    try {
      const r = await api("/admin/ventas", { method: "POST", body: {
        clienteId: cliente.id, tipoDocumentoId: docId ? Number(docId) : null, tipoPagoId: tipoPagoId ? Number(tipoPagoId) : null, adelanto: t.adel, recibido: esEfectivo && recibido !== "" && t.adel > 0 ? Number(recibido) : null, nota, cotizacionId: cot?.id ?? null, fechaEntrega: lineas.some((l) => l.tipo === "lente") && fechaEntrega ? fechaEntrega : null,
        items: lineas.map((l) => l.tipo === "lente" ? { tipo: "lente", expedienteId: l.expedienteId } : { tipo: "producto", productoId: l.productoId, cantidad: Number(l.cantidad), precioUnitario: l.fijo ? undefined : Number(l.precio) }) } });
      toast(`Venta ${r.data.numero} registrada correctamente`); nav(`/admin/ventas/${r.data.id}`);
    } catch (x) { setMsg(x.message); setBusy(false); }
  }

  return (
    <>
      <PageHead title="Nueva venta" sub="Busque al cliente, importe su examen y agregue productos."><Button variant="ghost" onClick={() => nav("/admin/ventas")}>Volver</Button></PageHead>
      {cot && <p className="notice notice--ok" role="status">Venta desde la cotización {cot.numero} para {cot.cliente}: se respetan sus precios y su descuento.
        {!cot.clienteId && " Busque o registre al cliente."}
        {cot.items.some((i) => i.tipo === "lente") && !lineas.some((l) => l.tipo === "lente") && " Para el lente hace falta su expediente: créelo o impórtelo abajo."}</p>}
      <div className="venta">
        <div className="venta__main">
          <section className="panel"><h2>Cliente</h2>
            <Typeahead label="Buscar cliente" placeholder="Nombre, cédula o RUC" fetcher={buscarClientes} render={(c) => <><strong>{c.nombre}</strong> <small>{c.documento ?? ""} {c.telefono ?? ""}</small></>}
              onSelect={elegirCliente} value={cliente && <p className="chosen">Cliente: <strong>{cliente.nombre}</strong>{cliente.esAfiliada ? `, empresa afiliada (${cliente.descuentoCorporativo} % de descuento)` : ""}</p>} />
          </section>

          {cliente && <section className="panel"><h2>Exámenes del cliente</h2>
            {examenes.length === 0 ? <p className="notice">Este cliente no tiene un expediente listo con el lente definido. <Link to={`/admin/clientes/nuevo-expediente?clienteId=${cliente.id}`}>Crear un expediente</Link> o abra el que ya tiene para completar el tipo de lente.</p> : (
              <ul className="exams">{examenes.map((x) => {
                const ya = lineas.some((l) => l.expedienteId === x.expedienteId);
                return (<li key={x.expedienteId} className="exam">
                  <div><strong>{x.numero}</strong> para {x.beneficiario}
                    <p className="sub">{x.tipoLente}{x.materiales.length ? `, ${x.materiales.join(" + ")}` : ""}{x.tratamiento ? `, ${x.tratamiento}` : ""}</p>
                    <p className="sub">OD {x.medidas.od}. OI {x.medidas.oi}.{x.montura ? ` Aro ${x.montura}.` : ""}</p>
                    <p className="sub">Lente {money(x.desglose.tipo)}, materiales {money(x.desglose.materiales)}, tratamiento {money(x.desglose.tratamiento)}</p></div>
                  <div className="exam__price"><strong className="num">{money(x.precio)}</strong>
                    <Button variant={ya ? "ghost" : "primary"} disabled={ya} onClick={() => importar(x)}>{ya ? "Importado" : "Importar examen"}</Button></div>
                </li>);
              })}</ul>)}
          </section>}

          {cliente && <section className="panel"><h2>Pedidos anteriores</h2>
            <details key={cliente.id}><summary>Ver lo que {cliente.nombre} pidió antes</summary><Historial clienteId={cliente.id} /></details>
          </section>}

          <section className="panel"><h2>Productos</h2>
            <Typeahead label="Agregar producto" placeholder="Modelo, color o código" fetcher={buscarProductos} minChars={1}
              render={(p) => <><strong>{prettyModel(p.modelo)}</strong> <small>{p.codigo}, stock {p.stock}, {p.precioVenta != null ? money(p.precioVenta) : "sin precio"}</small></>} onSelect={agregarProducto} />
          </section>

          <section className="panel"><h2>Detalle</h2>
            {lineas.length === 0 ? <Empty title="Aún no hay artículos" /> : (
              <div className="scroll-x"><table className="table"><thead><tr><th>Artículo</th><th className="r">Cant.</th><th className="r">Precio</th><th className="r">Subtotal</th><th><span className="visually-hidden">Quitar</span></th></tr></thead>
                <tbody>{lineas.map((l) => (
                  <tr key={l.key}><td>{l.descripcion}</td>
                    <td className="r">{l.tipo === "producto" ? <input className="mini" type="number" min="1" max={l.stock} value={l.cantidad} aria-label="Cantidad" onChange={(e) => cambiar(l.key, { cantidad: e.target.value })} onBlur={(e) => cambiar(l.key, { cantidad: Math.min(l.stock, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} /> : 1}</td>
                    <td className="r">{l.tipo === "producto" && !l.fijo ? <input className="mini mini--w" type="number" min="0" step="0.01" value={l.precio} aria-label="Precio" placeholder="Precio" onChange={(e) => cambiar(l.key, { precio: e.target.value })} /> : <span className="num">{money(l.precio)}</span>}</td>
                    <td className="r num">{money((Number(l.precio) || 0) * (Number(l.cantidad) || 0))}</td><td><Button variant="ghost" onClick={() => quitar(l.key)}>Quitar</Button></td></tr>))}</tbody></table></div>)}
          </section>
        </div>

        <aside className="venta__side panel" aria-label="Resumen">
          <h2>Resumen</h2>
          <dl className="totals">
            <div><dt>Subtotal</dt><dd className="num">{money(t.subtotal)}</dd></div>
            {t.descuento > 0 && <div><dt>Descuento</dt><dd className="num">- {money(t.descuento)}</dd></div>}
            <div className="totals__total"><dt>Total</dt><dd className="num">{money(t.total)}</dd></div>
          </dl>
          <div className="adelanto">
            <Field label="Adelanto" className="adelanto__field"><input type="number" min="0" step="0.01" value={adelanto} onChange={(e) => setAdelanto(e.target.value)} placeholder="0.00" /></Field>
            <button type="button" className="abtn abtn--ghost adelanto__auto" disabled={!t.total} onClick={() => setAdelanto(String(redondeo((t.total * pct) / 100)))} title={`Calcula el ${pct} % del total`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg> {pct} %
            </button>
          </div>
          <dl className="totals"><div className="totals__rest"><dt>Restante</dt><dd className="num">{money(t.restante)}</dd></div></dl>
          {estadoPago && <p className="estado-pago">Estado: <strong>{estadoPago}</strong>. El restante se cobra después desde la venta.</p>}
          <Field label="Forma de pago"><select value={tipoPagoId} onChange={(e) => setTipoPagoId(e.target.value)}>{cat.data?.tiposPago.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
          {esEfectivo && t.adel > 0 && <>
            <Field label="Efectivo recibido" hint="Opcional. Calcula el vuelto."><input type="number" inputMode="decimal" min="0" step="0.01" value={recibido} onChange={(e) => setRecibido(e.target.value)} /></Field>
            {recibido !== "" && <p className={`vuelto ${vuelto < 0 ? "vuelto--bad" : ""}`} role="status">{vuelto < 0 ? `Faltan ${money(-vuelto)}` : `Vuelto: ${money(vuelto)}`}</p>}
          </>}
          {lineas.some((l) => l.tipo === "lente") && <Field label="Entrega prometida" hint="Opcional. Avisa si los lentes se atrasan."><input type="date" min={todayISO()} value={fechaEntrega} onChange={(e) => setFechaEntrega(e.target.value)} /></Field>}
          <Field label="Documento"><select value={docId} onChange={(e) => setDocId(e.target.value)}>{cat.data?.tiposDocumento.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
          <Field label="Nota"><input value={nota} onChange={(e) => setNota(maskTexto(e.target.value))} maxLength={300} /></Field>
          {msg && <p className="field__error" role="alert">{msg}</p>}
          <Button onClick={guardar} busy={busy} className="wide">Registrar venta</Button>
        </aside>
      </div>
    </>
  );
}
