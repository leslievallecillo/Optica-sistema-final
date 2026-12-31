import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, prettyModel, todayISO } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Pagination, Skeleton, Typeahead, erroresDe, useToast, Campo, ImagenCampo, subirImagen } from "../ui.jsx";
import { Buscar, useFiltro } from "../Buscar.jsx";
import { maskCodigo, maskCorto, maskNombreEmpresa, maskRuc, maskTelefono, maskCorreo, maskDireccion, errRuc, errTelefono, errCorreo, errDireccion } from "../../lib/validar.js";
import { confirmar } from "../Alertas.jsx";
import { Acciones, useAccion, VerAnulados } from "../Acciones.jsx";

const NUEVO = { codigoAro: "", modelo: "", categoria: "aros", color: "", cantidad: "1", costoUnitario: "", precioVenta: "" };

// Alta de un producto que todavía no está en el inventario, sin salir de la compra.
function ProductoNuevo({ categorias, onAgregar, onCancelar }) {
  const [p, setP] = useState(NUEVO);
  const [errs, setErrs] = useState({});
  const [foto, setFoto] = useState(null);   // se sube al registrar la compra, cuando el producto ya existe
  const set = (k, m = (v) => v) => (e) => { setP((s) => ({ ...s, [k]: m(e.target.value) })); setErrs((x) => ({ ...x, [k]: undefined })); };
  const costo = Number(p.costoUnitario), precio = Number(p.precioVenta);
  function agregar() {
    const e = {};
    if (!p.modelo.trim()) e.modelo = "Escribe el modelo";
    if (!(Number(p.cantidad) >= 1)) e.cantidad = "Mínimo 1";
    if (!(costo > 0)) e.costoUnitario = "Escribe el costo";
    if (!(precio > 0)) e.precioVenta = "Escribe el precio de venta";
    else if (precio < costo) e.precioVenta = "Es menor que el costo";
    setErrs(e);
    if (!Object.keys(e).length) onAgregar({ ...p, foto });
  }
  return (
    <fieldset className="nuevo-prod" data-enter>
      <legend>Producto nuevo</legend>
      <div className="grid-2">
        <Field label="Modelo *" error={errs.modelo}><input value={p.modelo} onChange={set("modelo", maskCorto)} maxLength={120} autoFocus /></Field>
        <Field label="Código de aro (opcional)" hint="El código interno se asigna solo"><input value={p.codigoAro} onChange={set("codigoAro", maskCodigo)} maxLength={30} /></Field>
        <Field label="Categoría"><select value={p.categoria} onChange={set("categoria")}>{categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select></Field>
        <Field label="Color"><input value={p.color} onChange={set("color", maskCorto)} maxLength={40} /></Field>
      </div>
      <div className="grid-3">
        <Field label="Cantidad comprada *" error={errs.cantidad}><input type="number" min="1" step="1" value={p.cantidad} onChange={set("cantidad")} /></Field>
        <Field label="Costo unitario (C$) *" error={errs.costoUnitario}><input type="number" min="0" step="0.01" value={p.costoUnitario} onChange={set("costoUnitario")} /></Field>
        <Field label="Precio de venta (C$) *" error={errs.precioVenta} hint={costo > 0 && precio >= costo ? `Ganancia ${money(precio - costo)} (${Math.round(((precio - costo) / costo) * 100)} %)` : undefined}><input type="number" min="0" step="0.01" value={p.precioVenta} onChange={set("precioVenta")} /></Field>
      </div>
      <ImagenCampo label="foto" onFile={setFoto} />
      <div className="form-a__foot"><Button onClick={agregar}>Agregar a la compra</Button><Button variant="ghost" onClick={onCancelar}>Cancelar</Button></div>
    </fieldset>
  );
}

function NuevaCompra({ proveedores, compra: previa, onClose, onSaved }) {   // con compra se edita una ya registrada
  const toast = useToast();
  const [prov, setProv] = useState(String(previa?.proveedorId ?? "")); const [fecha, setFecha] = useState(previa ? String(previa.fecha).slice(0, 10) : todayISO()); const [items, setItems] = useState(() => (previa?.items ?? []).map((i) => ({ clave: i.productoId, productoId: i.productoId, nombre: `${prettyModel(i.modelo)} (${i.codigo})`, cantidad: i.cantidad, costoUnitario: i.costoUnitario, precioVenta: i.precioVenta ?? "" }))); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [creando, setCreando] = useState(false);
  const cats = useApi("/admin/inventario/categorias");
  const buscar = useCallback((q) => api(`/admin/inventario/productos?q=${encodeURIComponent(q)}&limit=8`).then((r) => r.data), []);
  const add = (p) => setItems((l) => l.some((i) => i.clave === p.id) ? l : [...l, { clave: p.id, productoId: p.id, nombre: `${prettyModel(p.modelo)} (${p.codigo})`, cantidad: 1, costoUnitario: p.costo, precioVenta: p.precioVenta ?? "" }]);
  const addNuevo = (n) => { setItems((l) => [...l, { clave: `n-${Date.now()}`, nuevo: n, nombre: n.modelo, cantidad: n.cantidad, costoUnitario: n.costoUnitario, precioVenta: n.precioVenta }]); setCreando(false); setMsg(""); };
  const upd = (clave, patch) => setItems((l) => l.map((i) => (i.clave === clave ? { ...i, ...patch } : i)));
  const total = items.reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.costoUnitario) || 0), 0);
  async function guardar() {
    setMsg("");
    if (items.some((i) => !(Number(i.cantidad) >= 1) || !(Number(i.costoUnitario) >= 0) || i.costoUnitario === "")) return setMsg("Revisa la cantidad y el costo de cada producto");
    setBusy(true);
    const lineas = items.map((i) => {
      const base = { cantidad: Number(i.cantidad), costoUnitario: Number(i.costoUnitario) };
      if (i.nuevo) { const { codigoAro, modelo, categoria, color } = i.nuevo; return { ...base, nuevo: { codigoAro, modelo, categoria, color, precioVenta: Number(i.precioVenta) } }; }
      return { ...base, productoId: i.productoId, ...(i.precioVenta !== "" && { precioVenta: Number(i.precioVenta) }) };
    });
    let compra;
    try { compra = (await api(previa ? `/admin/compras/${previa.id}` : "/admin/compras", { method: previa ? "PUT" : "POST", body: { proveedorId: prov ? Number(prov) : null, fecha, items: lineas } })).data; }
    catch (x) { setMsg(x.message); setBusy(false); return; }
    let sinFoto = 0;
    for (const [k, i] of items.filter((x) => x.nuevo).entries()) {
      if (!i.nuevo.foto) continue;
      const creado = compra.nuevos[k];   // el servidor los devuelve en el mismo orden
      try { await subirImagen(`/admin/inventario/productos/${creado.id}/imagen`, i.nuevo.foto); } catch { sinFoto += 1; }
    }
    if (sinFoto) toast(`La compra se registró, pero ${sinFoto} foto(s) no se subieron. Agrégalas desde Inventario.`, "bad");
    else toast(previa ? "Compra actualizada correctamente; existencias ajustadas" : "Compra registrada correctamente; existencias actualizadas");
    onSaved();
  }
  const celda = (i, k, etiqueta, ancho) => <td className="r"><input className={`mini ${ancho ?? ""}`} type="number" min="0" step={k === "cantidad" ? "1" : "0.01"} value={i[k]} aria-label={`${etiqueta} de ${i.nombre}`} onChange={(e) => upd(i.clave, { [k]: e.target.value })} /></td>;
  const unidades = items.reduce((s, i) => s + (Number(i.cantidad) || 0), 0);
  const datos = (
    <div className="grid-2">
      <Field label="Proveedor"><select value={prov} onChange={(e) => setProv(e.target.value)}><option value="">Sin proveedor</option>{proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
      <Field label="Fecha"><input type="date" value={fecha} max={todayISO()} onChange={(e) => setFecha(e.target.value)} /></Field>
    </div>
  );
  const buscador = <>
    <div className="agregar-prod">
      <Typeahead label="Agregar producto" placeholder="Modelo, color o código" fetcher={buscar} minChars={1} render={(p) => <><strong>{prettyModel(p.modelo)}</strong> <small>{p.codigo}, stock {p.stock}</small></>} onSelect={add} />
      <Button variant="ghost" onClick={() => setCreando(true)} disabled={creando || !cats.data}>Producto nuevo</Button>
    </div>
    {creando && cats.data && <ProductoNuevo categorias={cats.data} onAgregar={addNuevo} onCancelar={() => setCreando(false)} />}
  </>;
  const detalle = items.length === 0 ? <Empty title="Aún no hay artículos" /> : (
    <div className="scroll-x"><table className="table"><thead><tr><th>Artículo</th><th className="r">Cant.</th><th className="r">Costo unitario</th><th className="r">Precio de venta</th><th className="r">Subtotal</th><th><span className="visually-hidden">Quitar</span></th></tr></thead>
      <tbody>{items.map((i) => <tr key={i.clave}><td>{i.nombre} {i.nuevo && <Badge tone="info">Nuevo</Badge>} {i.nuevo?.foto && <Badge tone="ok">Con foto</Badge>}</td>
        {celda(i, "cantidad", "Cantidad")}{celda(i, "costoUnitario", "Costo unitario", "mini--w")}{celda(i, "precioVenta", "Precio de venta", "mini--w")}
        <td className="r num">{money((Number(i.cantidad) || 0) * (Number(i.costoUnitario) || 0))}</td>
        <td><Button variant="ghost" onClick={() => setItems((l) => l.filter((x) => x.clave !== i.clave))}>Quitar</Button></td></tr>)}</tbody></table></div>);
  const aviso = msg && <p className="field__error" role="alert">{msg}</p>;

  // Editar se hace en una ventana sobre el historial.
  if (previa) return (
    <Modal title={`Editar compra ${previa.numero}`} onClose={onClose} wide>
      <div className="form-a">
        {datos}{buscador}{detalle}
        <p className="total-line">Total de la compra: <strong className="num">{money(total)}</strong></p>
        {aviso}
        <div className="form-a__foot"><Button onClick={guardar} busy={busy} disabled={!items.length}>Guardar cambios</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </div>
    </Modal>
  );
  // Una compra nueva usa la misma distribución que Nueva venta y Nueva cotización.
  return (
    <div className="venta">
      <div className="venta__main">
        <section className="panel"><h2>Datos de la compra</h2>{datos}</section>
        <section className="panel"><h2>Productos</h2>{buscador}</section>
        <section className="panel"><h2>Detalle</h2>{detalle}</section>
      </div>
      <aside className="venta__side panel" aria-label="Resumen">
        <h2>Resumen</h2>
        <dl className="totals">
          <div><dt>Artículos</dt><dd className="num">{items.length}</dd></div>
          <div><dt>Unidades</dt><dd className="num">{unidades}</dd></div>
          <div className="totals__total"><dt>Total</dt><dd className="num">{money(total)}</dd></div>
        </dl>
        {aviso}
        <Button onClick={guardar} busy={busy} disabled={!items.length} className="wide">Registrar compra</Button>
      </aside>
    </div>
  );
}

function DetalleCompra({ c, onClose }) {
  const { data, error } = useApi(`/admin/compras/${c.id}`);
  return (
    <Modal title={`Compra ${c.numero}`} onClose={onClose} wide>
      {error && <ErrorBox error={error} />}{!data && !error && <Skeleton rows={3} />}
      {data && <>
        <p className="sub">{fmtDate(data.fecha)}. {data.proveedor ?? "Sin proveedor"}. <EstadoBadge estado={data.estado} /></p>
        <div className="scroll-x"><table className="table"><thead><tr><th>Código</th><th>Producto</th><th className="r">Cantidad</th><th className="r">Costo</th><th className="r">Subtotal</th></tr></thead>
          <tbody>{data.items.map((i) => <tr key={i.id}><td>{i.codigo}</td><td>{prettyModel(i.modelo)}</td><td className="r num">{i.cantidad}</td><td className="r num">{money(i.costoUnitario)}</td><td className="r num">{money(i.cantidad * i.costoUnitario)}</td></tr>)}</tbody></table></div>
        <p className="total-line">Total: <strong className="num">{money(data.total)}</strong></p>
      </>}
    </Modal>
  );
}

function EditarCompra({ c, proveedores, onClose, onSaved }) {
  const { data, error } = useApi(`/admin/compras/${c.id}`);
  if (data) return <NuevaCompra proveedores={proveedores} compra={data} onClose={onClose} onSaved={onSaved} />;
  return <Modal title={`Editar compra ${c.numero}`} onClose={onClose} wide>{error ? <ErrorBox error={error} /> : <Skeleton rows={3} />}</Modal>;
}

function FormProveedor({ prov, onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState({ nombre: "", ruc: "", telefono: "", correo: "", direccion: "", ...prov });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value }));
  const setV = (k) => (v) => setD((s) => ({ ...s, [k]: v }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({});
    try { await api(prov ? `/admin/compras/proveedores/${prov.id}` : "/admin/compras/proveedores", { method: prov ? "PUT" : "POST", body: d }); toast(prov ? "Proveedor actualizado correctamente" : "Proveedor registrado correctamente"); onSaved(); } catch (x) { setErrs(erroresDe(x)); toast(x.message, "bad"); setBusy(false); }
  }
  return (
    <Modal title={prov ? "Editar proveedor" : "Nuevo proveedor"} onClose={onClose}>
      <form className="form-a" onSubmit={guardar}>
        <Campo label="Nombre de la empresa" required value={d.nombre} onChange={setV("nombre")} mask={maskNombreEmpresa} error={errs.nombre} maxLength={120} />
        <div className="grid-2"><Campo label="RUC (opcional)" value={d.ruc} onChange={setV("ruc")} mask={maskRuc} check={errRuc} error={errs.ruc} maxLength={20} /><Campo label="Teléfono" type="tel" inputMode="numeric" value={d.telefono} onChange={setV("telefono")} mask={maskTelefono} check={errTelefono} error={errs.telefono} maxLength={20} placeholder="2222-3333" /></div>
        <Campo label="Correo" type="email" value={d.correo} onChange={setV("correo")} mask={maskCorreo} check={errCorreo} error={errs.correo} maxLength={120} />
        <Campo label="Dirección" value={d.direccion} onChange={setV("direccion")} mask={maskDireccion} check={errDireccion} error={errs.direccion} maxLength={200} />
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

const TITULOS = { historial: ["Historial de compras", "Cada compra suma sus existencias al inventario."], proveedores: ["Proveedores", "Quién nos surte los productos."] };

// Pantalla "Nueva compra": solo el formulario. Al guardar o cancelar se vuelve al historial.
export function CompraNueva() {
  useTitle("Nueva compra");
  const nav = useNavigate();
  const { data, error, reload } = useApi("/admin/compras/proveedores");
  const volver = () => nav("/admin/compras");
  return (
    <>
      <PageHead title="Nueva compra" sub="Al registrarla, sus existencias se suman al inventario."><Button variant="ghost" onClick={volver}>Volver</Button></PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}{!data && !error && <Skeleton />}
      {data && <NuevaCompra proveedores={data} onClose={volver} onSaved={volver} />}
    </>
  );
}

export default function Compras({ vista: pantalla = "historial" }) {
  useTitle(TITULOS[pantalla][0]);
  const toast = useToast();
  const tab = pantalla === "proveedores" ? "proveedores" : "compras";
  const [page, setPage] = useState(1); const [vista, setVista] = useState(null);
  const prov = useApi("/admin/compras/proveedores");
  const [anulados, setAnulados] = useState(false);
  const bajas = useApi(anulados ? "/admin/compras/proveedores?anulados=1" : null);
  const [texto, setTexto] = useState(""); const q = useDebounced(texto);
  const compras = useApi(`/admin/compras?${new URLSearchParams({ page, ...(q && { q }) })}`);
  const fil = useFiltro(anulados ? bajas.data : prov.data, (p) => [p.nombre, p.ruc, p.telefono, p.correo]);
  async function anular(c) {
    if (!(await confirmar(`¿Anular la compra ${c.numero}? Se restarán esas existencias del inventario.`))) return;
    try { await api(`/admin/compras/${c.id}/anular`, { method: "POST" }); toast("Compra anulada correctamente"); compras.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  async function quitarProv(p) {
    if (!(await confirmar(`¿Anular a ${p.nombre}?`))) return;
    try { await api(`/admin/compras/proveedores/${p.id}`, { method: "DELETE" }); toast("Proveedor anulado"); prov.reload(); bajas.reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const accion = useAccion(() => { compras.reload(); prov.reload(); bajas.reload(); });
  return (
    <>
      <PageHead title={TITULOS[pantalla][0]} sub={TITULOS[pantalla][1]}>
        {tab === "proveedores" ? <Button onClick={() => setVista({ modo: "prov" })}>Nuevo proveedor</Button> : <Link className="abtn abtn--primary" to="/admin/compras/nueva">Nueva compra</Link>}
      </PageHead>
      {tab === "compras" ? <>
        {compras.error && <ErrorBox error={compras.error} onRetry={compras.reload} />}
        {compras.loading && !compras.data && <Skeleton />}
        <div className="toolbar"><Buscar value={texto} onChange={(v) => { setTexto(v); setPage(1); }} placeholder="Número, proveedor, producto o fecha" sugerencias={(compras.data ?? []).flatMap((c) => [c.numero, c.proveedor])} /></div>
        {compras.data && (compras.data.length === 0 ? <Empty title={q ? "Ninguna compra coincide" : "Aún no hay compras"}><Link className="abtn abtn--primary" to="/admin/compras/nueva">Registrar una compra</Link></Empty> : (
          <div className="scroll-x"><table className="table"><thead><tr><th>Número</th><th>Fecha</th><th>Proveedor</th><th className="r">Total</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{compras.data.map((c) => <tr key={c.id}><td>{c.numero}</td><td>{fmtDate(c.fecha)}</td><td>{c.proveedor ?? <span className="muted">Sin proveedor</span>}</td><td className="r num">{money(c.total)}</td><td><EstadoBadge estado={c.estado} /></td>
              <td className="acts"><Button variant="ghost" onClick={() => setVista({ modo: "detalle", c })}>Ver detalle</Button>{c.estado === "registrada" && <><Acciones onEditar={() => setVista({ modo: "editar", c })} onAnular={() => anular(c)} /></>}{c.estado === "anulada" && <Acciones anulado onActivar={() => accion(`/admin/compras/${c.id}/activar`, { pregunta: `¿Activar la compra ${c.numero}? Sus existencias vuelven al inventario.`, hecho: "Compra activada" })} />}</td></tr>)}</tbody></table></div>))}
        <Pagination meta={compras.meta} onPage={setPage} />
      </> : <>
        {prov.error && <ErrorBox error={prov.error} onRetry={prov.reload} />}
        <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /><VerAnulados value={anulados} onChange={setAnulados} /></div>
        {prov.data && (fil.visibles.length === 0 ? <Empty title={anulados ? "No hay proveedores anulados" : "No hay proveedores"} /> : (
          <div className="scroll-x"><table className="table"><thead><tr><th>Nombre</th><th>RUC</th><th>Teléfono</th><th>Correo</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{fil.visibles.map((p) => <tr key={p.id}><td>{p.nombre}</td><td className="num">{p.ruc ?? ""}</td><td className="num">{p.telefono ?? ""}</td><td>{p.correo ?? ""}</td>
              <td className="acts"><Acciones anulado={anulados} onEditar={() => setVista({ modo: "prov", p })} onAnular={() => quitarProv(p)} onActivar={() => accion(`/admin/compras/proveedores/${p.id}/activar`, { hecho: "Proveedor activado" })} /></td></tr>)}</tbody></table></div>))}
      </>}
      {vista?.modo === "editar" && prov.data && <EditarCompra c={vista.c} proveedores={prov.data} onClose={() => setVista(null)} onSaved={() => { setVista(null); compras.reload(); }} />}
      {vista?.modo === "detalle" && <DetalleCompra c={vista.c} onClose={() => setVista(null)} />}
      {vista?.modo === "prov" && <FormProveedor prov={vista.p} onClose={() => setVista(null)} onSaved={() => { setVista(null); prov.reload(); }} />}
    </>
  );
}
