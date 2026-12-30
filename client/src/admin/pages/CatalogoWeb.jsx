import { useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { money } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, Field, ImagenCampo, Modal, PageHead, Skeleton, erroresDe, subirImagen, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";
import Foto from "../../components/Foto.jsx";
import { Buscar, useFiltro } from "../Buscar.jsx";
import { confirmar } from "../Alertas.jsx";
import { Acciones, useAccion } from "../Acciones.jsx";

const SECCIONES = { destacados: "Los más destacados", promociones: "Promociones especiales", otros: "Otros productos" };

function Formulario({ item, onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState({ seccion: "destacados", titulo: "", descripcion: "", precio: "", etiqueta: "", orden: 0, activo: true, ...item, precio: item?.precio ?? "", etiqueta: item?.etiqueta ?? "" });
  const [img, setImg] = useState(item?.imagenUrl ?? null); const [file, setFile] = useState(null);
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const setM = (k, m) => (e) => setD((s) => ({ ...s, [k]: m(e.target.value) }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try {
      const body = { ...d, precio: d.precio === "" ? null : Number(d.precio), orden: Number(d.orden) || 0 };
      const r = await api(item ? `/admin/config/catalogo-web/${item.id}` : "/admin/config/catalogo-web", { method: item ? "PUT" : "POST", body });
      const id = item?.id ?? r.data.id;
      if (file) { try { await subirImagen(`/admin/config/catalogo-web/${id}/imagen`, file); } catch (x) { toast(`La pieza se guardó, pero la imagen no se subió: ${x.message}`, "bad"); onSaved(); return; } }
      toast(item ? "Actualizado correctamente" : "Registrado correctamente"); onSaved();
    } catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title={item ? "Editar pieza" : "Nueva pieza del catálogo web"} onClose={onClose} wide>
      <form className="form-a" onSubmit={guardar}>
        <div className="grid-2">
          <Field label="Sección"><select value={d.seccion} onChange={set("seccion")}>{Object.entries(SECCIONES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Título" error={errs.titulo}><input value={d.titulo} onChange={setM("titulo", maskTexto)} required maxLength={100} /></Field>
        </div>
        <Field label="Descripción"><textarea rows={3} value={d.descripcion} onChange={setM("descripcion", maskTexto)} maxLength={400} /></Field>
        <div className="grid-3">
          <Field label="Precio (C$)" error={errs.precio} hint="Déjalo vacío si no aplica"><input type="number" min="0" max="10000000" step="0.01" value={d.precio} onChange={set("precio")} /></Field>
          <Field label="Etiqueta en lugar de precio" hint="Ej. 2x1, 20 % de descuento"><input value={d.etiqueta} onChange={setM("etiqueta", maskTexto)} maxLength={40} /></Field>
          <Field label="Orden"><input type="number" min="0" max="999" value={d.orden} onChange={set("orden")} /></Field>
        </div>
        <ImagenCampo label="imagen" url={img} onFile={setFile} />
        <label className="check"><input type="checkbox" checked={d.activo} onChange={set("activo")} /> Visible en el sitio público</label>
        {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

export default function CatalogoWeb() {
  useTitle("Catálogo web");
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/config/catalogo-web");
  const [vista, setVista] = useState(null);
  const fil = useFiltro(data, (i) => [i.titulo, i.descripcion, SECCIONES[i.seccion], i.etiqueta, i.precio, i.activo ? "Visible" : "Oculto"]);
  async function borrar(i) {
    if (!(await confirmar(`¿Eliminar "${i.titulo}" del catálogo web? No se puede deshacer.`))) return;
    try { await api(`/admin/config/catalogo-web/${i.id}`, { method: "DELETE" }); toast("Eliminado correctamente"); reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const accion = useAccion(reload);
  const activar = (i, activo) => accion(`/admin/config/catalogo-web/${i.id}`, { metodo: "PUT",
    cuerpo: { seccion: i.seccion, titulo: i.titulo, descripcion: i.descripcion ?? "", precio: i.precio, etiqueta: i.etiqueta ?? "", orden: i.orden, activo },
    ...(!activo && { pregunta: `¿Anular "${i.titulo}"? Dejará de verse en el sitio.` }), hecho: activo ? "Activado correctamente" : "Anulado correctamente" });
  return (
    <>
      <PageHead title="Catálogo web" sub="Piezas con imagen que se muestran en la portada y en Promociones del sitio público. Los productos del inventario salen aparte, en el catálogo."><Button onClick={() => setVista({})}>Nueva pieza</Button></PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data?.length > 0 && <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /></div>}
      {data && (data.length === 0 ? <Empty title="El catálogo web está vacío"><Button onClick={() => setVista({})}>Agregar la primera pieza</Button></Empty> : (
        <div className="scroll-x"><table className="table"><thead><tr><th>Imagen</th><th>Título</th><th>Sección</th><th className="r">Precio</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{fil.visibles.map((i) => (
            <tr key={i.id}><td>{i.imagenUrl ? <Foto className="thumb" src={i.imagenUrl} alt={i.titulo} /> : <span className="thumb thumb--empty" />}</td><td>{i.titulo}<small className="sub">{i.descripcion}</small></td><td>{SECCIONES[i.seccion]}</td>
              <td className="r num">{i.etiqueta || (i.precio != null ? money(i.precio) : "")}</td><td>{i.activo ? <Badge tone="ok">Visible</Badge> : <Badge>Oculto</Badge>}</td>
              <td className="acts"><Acciones anulado={!i.activo} onEditar={() => setVista({ item: i })} onAnular={() => activar(i, false)} onActivar={() => activar(i, true)} />{!i.activo && <Button variant="ghost" onClick={() => borrar(i)}>Eliminar</Button>}</td></tr>))}</tbody></table></div>))}
      {vista && <Formulario item={vista.item} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); }} />}
    </>
  );
}
