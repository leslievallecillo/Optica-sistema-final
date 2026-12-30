import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { money, prettyModel } from "../../lib/format.js";
import { Button, ErrorBox, Field, PageHead, Skeleton, Typeahead, useToast } from "../ui.jsx";
import { maskLetras, maskTelefono, maskTexto } from "../../lib/validar.js";

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Cotización nueva: cliente, lente y productos. Los precios vienen del inventario y del catálogo de lentes.
export default function Cotizador() {
  const { id } = useParams();   // con id se modifica una cotización guardada
  useTitle(id ? "Modificar cotización" : "Nueva cotización");
  const nav = useNavigate(); const toast = useToast();
  const previa = useApi(id ? `/admin/cotizaciones/${id}/editar` : null);
  const { data: c, error, loading, reload } = useApi("/admin/catalogos");
  const [cliente, setCliente] = useState(null); const [examenes, setExamenes] = useState([]); const [expediente, setExpediente] = useState(null);
  const [nombre, setNombre] = useState(""); const [telefono, setTelefono] = useState("");
  const [tipo, setTipo] = useState(""); const [mats, setMats] = useState([]); const [trat, setTrat] = useState("");
  const [productos, setProductos] = useState([]);
  const [desc, setDesc] = useState(""); const [dias, setDias] = useState("15"); const [nota, setNota] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const buscarClientes = useCallback((q) => api(`/admin/clientes/buscar?q=${encodeURIComponent(q)}`).then((r) => r.data), []);
  const buscar = useCallback((q) => api(`/admin/inventario/productos?q=${encodeURIComponent(q)}&limit=8`).then((r) => r.data), []);
  const cargada = useRef(false);
  useEffect(() => {
    const q = previa.data;
    if (!q || cargada.current) return;
    cargada.current = true;
    setCliente(q.cliente); setNombre(q.cliente ? "" : q.nombre); setTelefono(q.cliente ? "" : q.telefono ?? "");
    setTipo(q.lente?.tipo ?? ""); setMats(q.lente?.materiales ?? []); setTrat(String(q.lente?.tratamientoId ?? ""));
    setProductos(q.productos); setDesc(q.descuentoPct ? String(q.descuentoPct) : ""); setNota(q.nota ?? "");
    setDias(["8", "15", "30"].includes(String(q.validezDias)) ? String(q.validezDias) : "15");
    if (q.cliente) api(`/admin/ventas/clientes/${q.cliente.id}/expedientes`).then((r) => {
      setExamenes(r.data); setExpediente(r.data.find((x) => x.expedienteId === q.expedienteId) ?? null);
    }).catch(() => {});
  }, [previa.data]);
  if ((loading && !c) || (id && previa.loading)) return <Skeleton />;
  if (previa.error) return <ErrorBox error={previa.error} />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  async function elegirCliente(x) {
    setCliente(x); setExpediente(null); setNombre(""); setTelefono("");
    if (x.esAfiliada && !desc) setDesc(String(x.descuentoCorporativo || ""));
    const r = await api(`/admin/ventas/clientes/${x.id}/expedientes`).catch(() => ({ data: [] }));
    setExamenes(r.data);
  }
  const agregar = (p) => setProductos((l) => l.some((x) => x.id === p.id) ? l : [...l, { ...p, cantidad: 1, manual: "" }]);
  const cambiar = (pid, patch) => setProductos((l) => l.map((x) => (x.id === pid ? { ...x, ...patch } : x)));

  // Vista previa del total; el servidor vuelve a calcular todo al guardar.
  const tl = c.tiposLente.find((x) => x.codigo === tipo);
  const tr = c.tratamientos.find((x) => String(x.id) === trat);
  const elegidos = c.materiales.filter((m) => mats.includes(m.codigo));
  const lineas = [];
  if (expediente) lineas.push({ k: "lente", n: expediente.descripcion, d: `Expediente ${expediente.numero}`, t: expediente.precio });
  else if (tl) lineas.push({ k: "lente", n: `Lentes ${tl.nombre}`, d: [...elegidos.map((m) => m.nombre), tr?.nombre].filter(Boolean).join(", "), t: tl.precio + elegidos.reduce((s, m) => s + m.recargo, 0) + (tr?.precio ?? 0) });
  productos.forEach((p) => lineas.push({ k: p.id, n: prettyModel(p.modelo), d: `${p.codigo}, ${p.cantidad} unidad${p.cantidad > 1 ? "es" : ""}`, t: (p.precioVenta ?? (Number(p.manual) || 0)) * p.cantidad }));
  const subtotal = r2(lineas.reduce((s, l) => s + l.t, 0));
  const pct = Math.min(Math.max(Number(desc) || 0, 0), 100);
  const descuento = r2((subtotal * pct) / 100);
  const total = r2(subtotal - descuento);
  const provisional = !expediente && [tl, tr, ...elegidos].some((x) => x?.provisional);

  async function guardar() {
    setMsg("");
    if (!cliente && nombre.trim().length < 3) return setMsg("Elige un cliente o escribe su nombre");
    if (!lineas.length) return setMsg("Agrega un lente o un producto");
    const sinPrecio = productos.find((p) => p.precioVenta == null && !(Number(p.manual) > 0));
    if (sinPrecio) return setMsg(`Indica el precio de ${prettyModel(sinPrecio.modelo)}`);
    setBusy(true);
    try {
      const r = await api(id ? `/admin/cotizaciones/${id}` : "/admin/cotizaciones", { method: id ? "PUT" : "POST", body: {
        clienteId: cliente?.id ?? null, clienteNombre: cliente ? null : nombre.trim(), telefono: cliente ? null : telefono,
        expedienteId: expediente?.expedienteId ?? null, lente: !expediente && tipo ? { tipo, materiales: mats, tratamientoId: trat ? Number(trat) : null } : null,
        productos: productos.map((p) => ({ productoId: p.id, cantidad: p.cantidad, precio: p.precioVenta == null ? Number(p.manual) : undefined })),
        descuentoPct: pct, validezDias: Number(dias), nota } });
      toast(`Cotización ${r.data.numero} ${id ? "actualizada" : "guardada"}`); nav(`/admin/cotizaciones/${r.data.id}`);
    } catch (x) { setMsg(x.message); setBusy(false); }
  }

  return (
    <>
      <PageHead title={id ? `Modificar ${previa.data?.numero ?? "cotización"}` : "Nueva cotización"} sub={id ? "Al guardar se recalcula con los precios actuales y la vigencia cuenta desde hoy." : "Elige el lente y la montura: el precio se pone solo."}><Button variant="ghost" onClick={() => nav("/admin/cotizaciones")}>Volver</Button></PageHead>
      <div className="venta cotizador">
        <div className="venta__main">
          <section className="panel"><h2>Cliente</h2>
            <Typeahead label="Buscar cliente registrado" placeholder="Nombre, cédula o RUC" fetcher={buscarClientes} onSelect={elegirCliente}
              render={(x) => <><strong>{x.nombre}</strong> <small>{x.documento ?? ""} {x.telefono ?? ""}</small></>}
              value={cliente && <p className="chosen">Cliente: <strong>{cliente.nombre}</strong> <Button variant="ghost" onClick={() => { setCliente(null); setExamenes([]); setExpediente(null); }}>Cambiar</Button></p>} />
            {!cliente && <div className="grid-2">
              <Field label="O escribe el nombre" hint="Si todavía no es cliente"><input value={nombre} onChange={(e) => setNombre(maskLetras(e.target.value))} maxLength={120} /></Field>
              <Field label="Teléfono" hint="Para enviarla por WhatsApp"><input type="tel" inputMode="numeric" value={telefono} onChange={(e) => setTelefono(maskTelefono(e.target.value))} placeholder="0000-0000" /></Field>
            </div>}
          </section>

          <section className="panel"><h2>Lente</h2>
            {examenes.length > 0 && <Field label="Usar su examen de la vista" hint="Trae el lente y las medidas del expediente">
              <select value={expediente?.expedienteId ?? ""} onChange={(e) => setExpediente(examenes.find((x) => String(x.expedienteId) === e.target.value) ?? null)}>
                <option value="">No, elegirlo a mano</option>{examenes.map((x) => <option key={x.expedienteId} value={x.expedienteId}>{x.numero} para {x.beneficiario} ({money(x.precio)})</option>)}
              </select></Field>}
            {!expediente && <>
              <Field label="Tipo de lente"><select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Sin lente (solo productos)</option>{c.tiposLente.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre} · {money(x.precio)}</option>)}</select></Field>
              {tipo && <>
                <fieldset className="fieldset-plain"><legend className="field__label">Material</legend>
                  <div className="chips">{c.materiales.map((m) => <label key={m.codigo} className="check"><input type="checkbox" checked={mats.includes(m.codigo)} onChange={(e) => setMats((l) => e.target.checked ? [...l, m.codigo] : l.filter((x) => x !== m.codigo))} /> {m.nombre}{m.recargo > 0 ? ` (+ ${money(m.recargo)})` : ""}</label>)}</div>
                </fieldset>
                <Field label="Tratamiento"><select value={trat} onChange={(e) => setTrat(e.target.value)}><option value="">Ninguno</option>{c.tratamientos.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.precio > 0 ? ` (+ ${money(x.precio)})` : ""}</option>)}</select></Field>
              </>}
            </>}
          </section>

          <section className="panel"><h2>Montura y accesorios</h2>
            <Typeahead label="Buscar montura o accesorio" placeholder="Modelo, color o código" minChars={1} fetcher={buscar} onSelect={agregar}
              render={(p) => <><strong>{prettyModel(p.modelo)}</strong> <small>{p.codigo} {p.color ?? ""}, stock {p.stock}</small> <strong className="num">{p.precioVenta != null ? money(p.precioVenta) : "sin precio"}</strong></>} />
            {productos.length === 0 ? <p className="muted">Todavía no hay productos en esta cotización.</p> : (
              <div className="scroll-x"><table className="table"><thead><tr><th>Producto</th><th className="r">Cant.</th><th className="r">Precio</th><th className="r">Importe</th><th><span className="visually-hidden">Quitar</span></th></tr></thead>
                <tbody>{productos.map((p) => <tr key={p.id}>
                  <td><strong>{prettyModel(p.modelo)}</strong><small className="sub">{p.codigo}{p.color ? `, ${p.color}` : ""}, quedan {p.stock}</small></td>
                  <td className="r"><input className="mini" type="number" min="1" max="100" aria-label="Cantidad" value={p.cantidad} onChange={(e) => cambiar(p.id, { cantidad: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} /></td>
                  <td className="r num">{p.precioVenta != null ? money(p.precioVenta) : <input className="mini mini--w" type="number" min="0" step="0.01" aria-label="Precio" placeholder="Precio" value={p.manual} onChange={(e) => cambiar(p.id, { manual: e.target.value })} />}</td>
                  <td className="r num">{money((p.precioVenta ?? (Number(p.manual) || 0)) * p.cantidad)}</td>
                  <td><Button variant="ghost" onClick={() => setProductos((l) => l.filter((x) => x.id !== p.id))}>Quitar</Button></td></tr>)}</tbody></table></div>)}
          </section>
        </div>

        <aside className="venta__side panel" aria-label="Resumen">
          <h2>Resumen</h2>
          {lineas.length === 0 ? <p className="muted">Aquí aparece el detalle con sus precios.</p> : (
            <dl className="totals">
              {lineas.map((l) => <div key={l.k}><dt>{l.n}{l.d && <small className="sub">{l.d}</small>}</dt><dd className="num">{money(l.t)}</dd></div>)}
              {descuento > 0 && <div><dt>Descuento {pct} %</dt><dd className="num">- {money(descuento)}</dd></div>}
              <div className="totals__total"><dt>Total</dt><dd className="num">{money(total)}</dd></div>
            </dl>)}
          {provisional && <p className="notice">Hay precios de lente marcados como provisionales: confírmalos antes de prometerlos.</p>}
          <div className="grid-2">
            <Field label="Descuento (%)"><input type="number" min="0" max="100" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="0" /></Field>
            <Field label="Válida por"><select value={dias} onChange={(e) => setDias(e.target.value)}>{["8", "15", "30"].map((x) => <option key={x} value={x}>{x} días</option>)}</select></Field>
          </div>
          <Field label="Nota para el cliente"><input value={nota} onChange={(e) => setNota(maskTexto(e.target.value))} maxLength={300} /></Field>
          {msg && <p className="field__error" role="alert">{msg}</p>}
          <Button onClick={guardar} busy={busy} className="wide">{id ? "Guardar cambios" : "Guardar cotización"}</Button>
        </aside>
      </div>
    </>
  );
}
