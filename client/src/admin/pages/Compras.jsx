import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, prettyModel, todayISO } from "../../lib/format.js";
import { Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Pagination, Skeleton, Typeahead, erroresDe, useToast, Campo } from "../ui.jsx";
import { maskNombreEmpresa, maskRuc, maskTelefono, maskCorreo, maskDireccion, errRuc, errTelefono, errCorreo, errDireccion } from "../../lib/validar.js";

function NuevaCompra({ proveedores, onClose, onSaved }) {
  const toast = useToast();
  const [prov, setProv] = useState(""); const [fecha, setFecha] = useState(todayISO()); const [items, setItems] = useState([]); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const buscar = useCallback((q) => api(`/admin/inventario/productos?q=${encodeURIComponent(q)}&limit=8`).then((r) => r.data), []);
  const add = (p) => setItems((l) => l.some((i) => i.productoId === p.id) ? l : [...l, { productoId: p.id, nombre: `${prettyModel(p.modelo)} (${p.codigo})`, cantidad: 1, costoUnitario: p.costo }]);
  const upd = (id, patch) => setItems((l) => l.map((i) => (i.productoId === id ? { ...i, ...patch } : i)));
  const total = items.reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.costoUnitario) || 0), 0);
  async function guardar() {
    setMsg(""); setBusy(true);
    try { await api("/admin/compras", { method: "POST", body: { proveedorId: prov ? Number(prov) : null, fecha, items: items.map((i) => ({ productoId: i.productoId, cantidad: Number(i.cantidad), costoUnitario: Number(i.costoUnitario) })) } }); toast("Compra registrada y existencias actualizadas"); onSaved(); }
    catch (x) { setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title="Nueva compra" onClose={onClose} wide>
      <div className="form-a">
        <div className="grid-2">
          <Field label="Proveedor"><select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">Sin proveedor</option>{proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
          <Field label="Fecha"><input type="date" value={fecha} max={todayISO()} onChange={(e) => setFecha(e.target.value)} /></Field>
        </div>
        <Typeahead label="Agregar producto" placeholder="Modelo, color o código" fetcher={buscar} minChars={1} render={(p) => <><strong>{prettyModel(p.modelo)}</strong> <small>{p.codigo}, stock {p.stock}</small></>} onSelect={add} />
        {items.length > 0 && <table className="table"><thead><tr><th>Producto</th><th className="r">Cantidad</th><th className="r">Costo unitario</th><th className="r">Subtotal</th></tr></thead>
          <tbody>{items.map((i) => <tr key={i.productoId}><td>{i.nombre}</td>
            <td className="r"><input className="mini" type="number" min="1" value={i.cantidad} aria-label="Cantidad" onChange={(e) => upd(i.productoId, { cantidad: e.target.value })} /></td>
            <td className="r"><input className="mini mini--w" type="number" min="0" step="0.01" value={i.costoUnitario} aria-label="Costo unitario" onChange={(e) => upd(i.productoId, { costoUnitario: e.target.value })} /></td>
            <td className="r num">{money((Number(i.cantidad) || 0) * (Number(i.costoUnitario) || 0))}</td></tr>)}</tbody></table>}
        <p className="total-line">Total de la compra: <strong className="num">{money(total)}</strong></p>
        {msg && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button onClick={guardar} busy={busy} disabled={!items.length}>Registrar compra</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </div>
    </Modal>
  );
}

function DetalleCompra({ c, onClose }) {
  const { data, error } = useApi(`/admin/compras/${c.id}`);
  return (
    <Modal title={`Compra ${c.numero}`} onClose={onClose} wide>
      {error && <ErrorBox error={error} />}{!data && !error && <Skeleton rows={3} />}
      {data && <>
        <p className="sub">{fmtDate(data.fecha)}. {data.proveedor ?? "Sin proveedor"}. <EstadoBadge estado={data.estado} /></p>
        <table className="table"><thead><tr><th>Código</th><th>Producto</th><th className="r">Cantidad</th><th className="r">Costo</th><th className="r">Subtotal</th></tr></thead>
          <tbody>{data.items.map((i) => <tr key={i.id}><td>{i.codigo}</td><td>{prettyModel(i.modelo)}</td><td className="r num">{i.cantidad}</td><td className="r num">{money(i.costoUnitario)}</td><td className="r num">{money(i.cantidad * i.costoUnitario)}</td></tr>)}</tbody></table>
        <p className="total-line">Total: <strong className="num">{money(data.total)}</strong></p>
      </>}
    </Modal>
  );
}

function FormProveedor({ prov, onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState({ nombre: "", ruc: "", telefono: "", correo: "", direccion: "", ...prov });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value }));
  const setV = (k) => (v) => setD((s) => ({ ...s, [k]: v }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({});
    try { await api(prov ? `/admin/compras/proveedores/${prov.id}` : "/admin/compras/proveedores", { method: prov ? "PUT" : "POST", body: d }); toast("Proveedor guardado"); onSaved(); } catch (x) { setErrs(erroresDe(x)); setBusy(false); }
  }
  return (
    <Modal title={prov ? "Editar proveedor" : "Nuevo proveedor"} onClose={onClose}>
      <form className="form-a" onSubmit={guardar}>
        <Campo label="Nombre de la empresa" required value={d.nombre} onChange={setV("nombre")} mask={maskNombreEmpresa} error={errs.nombre} maxLength={120} />
        <div className="grid-2"><Campo label="RUC" value={d.ruc} onChange={setV("ruc")} mask={maskRuc} check={errRuc} error={errs.ruc} maxLength={14} /><Campo label="Teléfono" type="tel" inputMode="numeric" value={d.telefono} onChange={setV("telefono")} mask={maskTelefono} check={errTelefono} error={errs.telefono} maxLength={9} placeholder="2222-3333" /></div>
        <Campo label="Correo" type="email" value={d.correo} onChange={setV("correo")} mask={maskCorreo} check={errCorreo} error={errs.correo} maxLength={120} />
        <Campo label="Dirección" value={d.direccion} onChange={setV("direccion")} mask={maskDireccion} check={errDireccion} error={errs.direccion} maxLength={200} />
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

const TITULOS = { historial: ["Historial de compras", "Cada compra suma sus existencias al inventario."], nueva: ["Nueva compra", "Cada compra suma sus existencias al inventario."], proveedores: ["Proveedores", "Quién nos surte los productos."] };

export default function Compras({ vista: pantalla = "historial" }) {
  useTitle(TITULOS[pantalla][0]);
  const toast = useToast(); const nav = useNavigate();
  const tab = pantalla === "proveedores" ? "proveedores" : "compras";
  const [page, setPage] = useState(1); const [vista, setVista] = useState(pantalla === "nueva" ? { modo: "compra" } : null);
  const prov = useApi("/admin/compras/proveedores");
  const compras = useApi(`/admin/compras?page=${page}`);
  async function anular(c) {
    if (!window.confirm(`¿Anular la compra ${c.numero}? Se restarán esas existencias del inventario.`)) return;
    try { await api(`/admin/compras/${c.id}/anular`, { method: "POST" }); toast("Compra anulada"); compras.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  async function quitarProv(p) { if (window.confirm(`¿Desactivar a ${p.nombre}?`)) { await api(`/admin/compras/proveedores/${p.id}`, { method: "DELETE" }); prov.reload(); } }
  return (
    <>
      <PageHead title={TITULOS[pantalla][0]} sub={TITULOS[pantalla][1]}>
        {tab === "proveedores" ? <Button onClick={() => setVista({ modo: "prov" })}>Nuevo proveedor</Button> : <Button onClick={() => setVista({ modo: "compra" })}>Nueva compra</Button>}
      </PageHead>
      {tab === "compras" ? <>
        {compras.error && <ErrorBox error={compras.error} onRetry={compras.reload} />}
        {compras.loading && !compras.data && <Skeleton />}
        {compras.data && (compras.data.length === 0 ? <Empty title="Aún no hay compras"><Button onClick={() => setVista({ modo: "compra" })}>Registrar la primera</Button></Empty> : (
          <table className="table"><thead><tr><th>Número</th><th>Fecha</th><th>Proveedor</th><th className="r">Total</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{compras.data.map((c) => <tr key={c.id}><td>{c.numero}</td><td>{fmtDate(c.fecha)}</td><td>{c.proveedor ?? <span className="muted">Sin proveedor</span>}</td><td className="r num">{money(c.total)}</td><td><EstadoBadge estado={c.estado} /></td>
              <td className="acts"><Button variant="ghost" onClick={() => setVista({ modo: "detalle", c })}>Ver detalle</Button>{c.estado === "registrada" && <Button variant="ghost" onClick={() => anular(c)}>Anular</Button>}</td></tr>)}</tbody></table>))}
        <Pagination meta={compras.meta} onPage={setPage} />
      </> : <>
        {prov.data && (prov.data.length === 0 ? <Empty title="Aún no hay proveedores" /> : (
          <table className="table"><thead><tr><th>Nombre</th><th>RUC</th><th>Teléfono</th><th>Correo</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{prov.data.map((p) => <tr key={p.id}><td>{p.nombre}</td><td className="num">{p.ruc ?? ""}</td><td className="num">{p.telefono ?? ""}</td><td>{p.correo ?? ""}</td>
              <td className="acts"><Button variant="ghost" onClick={() => setVista({ modo: "prov", p })}>Editar</Button><Button variant="ghost" onClick={() => quitarProv(p)}>Desactivar</Button></td></tr>)}</tbody></table>))}
      </>}
      {vista?.modo === "compra" && prov.data && <NuevaCompra proveedores={prov.data} onClose={() => { setVista(null); if (pantalla === "nueva") nav("/admin/compras"); }} onSaved={() => { setVista(null); if (pantalla === "nueva") nav("/admin/compras"); else compras.reload(); }} />}
      {vista?.modo === "detalle" && <DetalleCompra c={vista.c} onClose={() => setVista(null)} />}
      {vista?.modo === "prov" && <FormProveedor prov={vista.p} onClose={() => setVista(null)} onSaved={() => { setVista(null); prov.reload(); }} />}
    </>
  );
}
