import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, prettyModel } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, Field, ImagenCampo, Modal, PageHead, Pagination, Skeleton, erroresDe, subirImagen, useToast } from "../ui.jsx";
import { maskCodigo, maskTexto, maskLetras } from "../../lib/validar.js";
import { useAuth } from "../Auth.jsx";
import Foto from "../../components/Foto.jsx";
import { Buscar } from "../Buscar.jsx";
import { confirmar } from "../Alertas.jsx";
import { Acciones, useAccion, VerAnulados } from "../Acciones.jsx";

const VACIO = { codigo: "", codigoAro: "", modelo: "", categoria: "aros", color: "", material: "", forma: "", genero: "", descripcion: "", costo: 0, precioVenta: "", stockMinimo: 0, publicado: true };

function FormProducto({ producto, categorias, puedeEditar, onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState(producto ? { ...VACIO, ...producto, categoria: producto.categoriaSlug, precioVenta: producto.precioVenta ?? "", color: producto.color ?? "", material: producto.material ?? "", forma: producto.forma ?? "", genero: producto.genero ?? "", codigoAro: producto.codigoAro ?? "" } : VACIO);
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [img, setImg] = useState(producto?.imagenUrl ?? null); const [archivo, setArchivo] = useState(null);
  const siguiente = useApi(producto ? null : `/admin/inventario/siguiente-codigo?categoria=${d.categoria}`);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const setM = (k, m) => (e) => setD((s) => ({ ...s, [k]: m(e.target.value) }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try {
      const body = { ...d, codigo: undefined, costo: Number(d.costo) || 0, stockMinimo: Number(d.stockMinimo) || 0, precioVenta: d.precioVenta === "" ? null : Number(d.precioVenta) };
      const r = await api(producto ? `/admin/inventario/productos/${producto.id}` : "/admin/inventario/productos", { method: producto ? "PUT" : "POST", body });
      if (archivo) { try { await subirImagen(`/admin/inventario/productos/${r.data.id}/imagen`, archivo); } catch (x) { toast(`Producto guardado, pero la imagen no se subió: ${x.message}`, "bad"); onSaved(); return; } }
      toast(producto ? "Producto actualizado correctamente" : "Producto registrado correctamente"); onSaved();
    } catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  async function baja() {
    if (!(await confirmar(`¿Anular el producto ${producto.codigo}? Saldrá del inventario y del catálogo; podrás activarlo después.`))) return;
    try { await api(`/admin/inventario/productos/${producto.id}`, { method: "DELETE" }); toast("Producto anulado"); onSaved(); } catch (x) { toast(x.message, "bad"); }
  }
  return (
    <Modal title={producto ? "Editar producto" : "Nuevo producto"} onClose={onClose} wide>
      <form className="form-a" onSubmit={guardar}>
        <fieldset disabled={!puedeEditar} className="bare">
          <div className="grid-3">
            <Field label="Código" hint="Automático según la categoría"><input value={producto ? d.codigo : (siguiente.data?.codigo ?? "")} readOnly tabIndex={-1} className="solo-lectura" /></Field>
            <Field label="Código de aro (opcional)" error={errs.codigoAro} hint="El que trae el lente"><input value={d.codigoAro} onChange={setM("codigoAro", maskCodigo)} maxLength={30} /></Field>
            <Field label="Modelo" error={errs.modelo}><input value={d.modelo} onChange={setM("modelo", maskTexto)} required maxLength={120} /></Field>
            <Field label="Categoría"><select value={d.categoria} onChange={set("categoria")}>{categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select></Field>
            <Field label="Color"><input value={d.color} onChange={setM("color", maskLetras)} maxLength={40} /></Field>
            <Field label="Material"><input value={d.material} onChange={setM("material", maskTexto)} maxLength={40} /></Field>
            <Field label="Forma"><input value={d.forma} onChange={setM("forma", maskLetras)} maxLength={40} /></Field>
            <Field label="Para"><select value={d.genero} onChange={set("genero")}><option value="">Sin definir</option><option value="mujer">Mujer</option><option value="hombre">Hombre</option><option value="unisex">Unisex</option><option value="ninos">Niños</option></select></Field>
            <Field label="Costo (C$)"><input type="number" min="0" max="10000000" step="0.01" value={d.costo} onChange={set("costo")} /></Field>
            <Field label="Precio de venta (C$)" hint="Vacío = aún sin precio"><input type="number" min="0" max="10000000" step="0.01" value={d.precioVenta} onChange={set("precioVenta")} /></Field>
            <Field label="Stock mínimo"><input type="number" min="0" max="100000" step="1" value={d.stockMinimo} onChange={set("stockMinimo")} /></Field>
          </div>
          <Field label="Descripción"><textarea rows={2} value={d.descripcion} onChange={setM("descripcion", maskTexto)} maxLength={600} /></Field>
          <label className="check"><input type="checkbox" checked={d.publicado} onChange={set("publicado")} /> Mostrar en el catálogo público</label>
        </fieldset>
        {puedeEditar && (producto ? <ImagenCampo label="Foto del producto" url={img} endpoint={`/admin/inventario/productos/${producto.id}/imagen`} onUploaded={setImg} /> : <ImagenCampo label="Foto del producto" onFile={setArchivo} />)}
        {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
        {puedeEditar && <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button>{producto?.activo && <Button variant="ghost" onClick={baja}>Anular</Button>}</div>}
      </form>
    </Modal>
  );
}

function Kardex({ p, puedeEditar, onClose, onChanged }) {
  const toast = useToast();
  const { data, reload } = useApi(`/admin/inventario/productos/${p.id}/kardex`);
  const [cant, setCant] = useState(""); const [nota, setNota] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function ajustar(e) {
    e.preventDefault(); setMsg(""); setBusy(true);
    try { await api(`/admin/inventario/productos/${p.id}/ajuste`, { method: "POST", body: { cantidad: Number(cant), nota } }); toast("Ajuste registrado correctamente"); setCant(""); setNota(""); reload(); onChanged(); } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  const TIPO = { inicial: "Inventario inicial", compra: "Compra", venta: "Venta", devolucion: "Devolución", ajuste: "Ajuste" };
  return (
    <Modal title={`Kardex de ${prettyModel(p.modelo)}`} onClose={onClose} wide>
      <p>Existencias actuales: <strong className="num">{p.stock}</strong></p>
      {puedeEditar && <form className="inline-form" onSubmit={ajustar}>
        <Field label="Ajuste (+ entra, − sale)"><input type="number" step="1" min="-100000" max="100000" value={cant} onChange={(e) => setCant(e.target.value)} required /></Field>
        <Field label="Motivo"><input value={nota} onChange={(e) => setNota(maskTexto(e.target.value))} required minLength={3} maxLength={200} /></Field>
        <Button type="submit" busy={busy}>Aplicar ajuste</Button></form>}
      {msg && <p className="field__error" role="alert">{msg}</p>}
      <table className="table"><thead><tr><th>Fecha</th><th>Movimiento</th><th className="r">Cantidad</th><th>Nota</th><th>Usuario</th></tr></thead>
        <tbody>{data?.map((m) => <tr key={m.id}><td>{fmtDate(m.creadoEn)}</td><td>{TIPO[m.tipo]}</td><td className="r num">{m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}</td><td>{m.nota}</td><td>{m.usuario ?? ""}</td></tr>)}</tbody></table>
    </Modal>
  );
}

export default function Inventario() {
  useTitle("Inventario");
  const { tiene } = useAuth(); const puedeEditar = tiene("inventario_editar");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [texto, setTexto] = useState(q); const dq = useDebounced(texto);
  const set = useCallback((patch) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries({ page: "", ...patch })) v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }); }, [params, setParams]);
  useEffect(() => { if (dq !== q) set({ q: dq }); }, [dq]); // eslint-disable-line
  const [vista, setVista] = useState(null);
  const anulados = params.get("inactivos") === "1";
  const cats = useApi("/admin/inventario/categorias");
  const alertas = useApi("/admin/inventario/alertas");
  const [verAlertas, setVerAlertas] = useState(false);
  const { data, meta, error, loading, reload } = useApi(`/admin/inventario/productos?${new URLSearchParams([...params.entries()].filter(([, v]) => v))}&limit=25`);
  const accion = useAccion(() => { reload(); alertas.reload(); });
  const toast = useToast();
  // Desde la alerta de reposición se abre directamente la ficha del producto.
  const abrir = (id) => api(`/admin/inventario/productos/${id}`).then((r) => setVista({ modo: "form", p: r.data })).catch((x) => toast(x.message, "bad"));
  return (
    <>
      <PageHead title="Inventario" sub={meta ? `Valor del inventario filtrado (a costo): ${money(meta.valorInventario)}` : undefined}>
        {puedeEditar && <Button onClick={() => setVista({ modo: "form" })}>Nuevo producto</Button>}
      </PageHead>
      {alertas.data?.length > 0 && (
        <section className="alerta" aria-label="Alertas de stock">
          <div className="alerta__head">
            <p><strong>{alertas.data.length} {alertas.data.length === 1 ? "producto necesita" : "productos necesitan"} reposición</strong>
              {alertas.data.some((a) => a.stock === 0) && <>, {alertas.data.filter((a) => a.stock === 0).length} sin existencias</>}</p>
            <div className="alerta__btns">
              <Button variant="ghost" onClick={() => setVerAlertas((v) => !v)}>{verAlertas ? "Ocultar" : "Ver cuáles"}</Button>
              <Button variant="ghost" onClick={() => set({ bajoStock: "1", sinPrecio: "", conStock: "" })}>Filtrar la tabla</Button>
            </div>
          </div>
          {verAlertas && <div className="scroll-x alerta__tabla"><table className="table"><thead><tr><th>Producto</th><th>Código</th><th>Color</th><th className="r">Existencia</th><th className="r">Mínimo</th></tr></thead>
            <tbody>{alertas.data.map((a) => (
              <tr key={a.id} className="fila-ir" onClick={() => abrir(a.id)}><td><button type="button" className="linkish">{prettyModel(a.modelo)}</button></td><td className="num">{a.codigo}</td><td>{a.color ?? ""}</td>
                <td className={`r num ${a.stock === 0 ? "agotado" : ""}`}>{a.stock === 0 ? "Agotado" : a.stock}</td><td className="r num">{a.stockMinimo}</td></tr>))}</tbody></table></div>}
        </section>)}
      <div className="toolbar">
        <Buscar value={texto} onChange={setTexto} placeholder="Modelo, color o código" sugerencias={(data ?? []).flatMap((p) => [prettyModel(p.modelo), p.codigo, p.color])} />
        <VerAnulados value={anulados} onChange={(v) => set({ inactivos: v ? "1" : "" })} />
        <Field label="Categoría"><select value={params.get("categoria") ?? ""} onChange={(e) => set({ categoria: e.target.value })}><option value="">Todas</option>{cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select></Field>
        <Field label="Filtro"><select value={params.get("bajoStock") ? "bajo" : params.get("sinPrecio") ? "precio" : params.get("conStock") ? "stock" : ""} onChange={(e) => set({ bajoStock: e.target.value === "bajo" ? "1" : "", sinPrecio: e.target.value === "precio" ? "1" : "", conStock: e.target.value === "stock" ? "1" : "" })}>
          <option value="">Todos</option><option value="stock">Con existencias</option><option value="bajo">Stock bajo</option><option value="precio">Sin precio de venta</option></select></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay productos con esos filtros" /> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr><th><span className="visually-hidden">Foto</span></th><th>Código</th><th>Modelo</th><th>Categoría</th><th>Color</th><th className="r">Stock</th><th className="r">Costo</th><th className="r">Precio</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data.map((p) => (
            <tr key={p.id}><td className="thumbcell">{p.imagenUrl ? <Foto className="thumb" src={p.imagenUrl} alt={`Foto de ${prettyModel(p.modelo)}`} loading="lazy" /> : <span className="thumb thumb--empty" aria-hidden="true" />}</td><td className="num">{p.codigo}{p.codigoAro && <small className="sub">Aro {p.codigoAro}</small>}</td><td>{prettyModel(p.modelo)} {!p.publicado && <Badge>Oculto</Badge>}</td><td>{p.categoria}</td><td>{p.color ?? ""}</td>
              <td className="r num">{p.stock} {p.stock === 0 ? <Badge tone="bad">Agotado</Badge> : p.stockMinimo > 0 && p.stock <= p.stockMinimo && <Badge tone="warn">Bajo</Badge>}</td>
              <td className="r num">{money(p.costo)}</td><td className="r num">{p.precioVenta != null ? money(p.precioVenta) : <span className="muted">Por definir</span>}</td>
              <td className="acts">{anulados ? <Acciones anulado onActivar={puedeEditar ? () => accion(`/admin/inventario/productos/${p.id}/activar`, { hecho: "Producto activado" }) : undefined} /> : <>
                <Acciones editar={puedeEditar ? "Editar" : "Ver"} onEditar={() => setVista({ modo: "form", p })}
                  onAnular={puedeEditar ? () => accion(`/admin/inventario/productos/${p.id}`, { metodo: "DELETE", pregunta: `¿Anular el producto ${p.codigo}? Saldrá del inventario y del catálogo.`, hecho: "Producto anulado" }) : undefined} /><Button variant="ghost" onClick={() => setVista({ modo: "kardex", p })}>Kardex</Button></>}</td></tr>))}</tbody>
        </table></div>))}
      <Pagination meta={meta} onPage={(p) => set({ page: String(p) })} />
      {vista?.modo === "form" && cats.data && <FormProducto producto={vista.p} categorias={cats.data} puedeEditar={puedeEditar} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); alertas.reload(); }} />}
      {vista?.modo === "kardex" && <Kardex p={vista.p} puedeEditar={puedeEditar} onClose={() => setVista(null)} onChanged={() => { reload(); alertas.reload(); }} />}
    </>
  );
}
