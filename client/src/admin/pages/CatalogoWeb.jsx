import { useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { money } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, FormMsg, Field, ImagenCampo, Modal, PageHead, Skeleton, erroresDe, subirImagen, useToast } from "../ui.jsx";
import { maskCorto, maskTexto } from "../../lib/validar.js";
import Foto from "../../components/Foto.jsx";
import { Buscar, useFiltro } from "../Buscar.jsx";
import { confirmar } from "../Alertas.jsx";
import { Acciones, useAccion } from "../Acciones.jsx";

// Los tres lugares del sitio público donde se puede publicar.
const SECCIONES = { otros: "Catálogo", destacados: "Carrusel de destacados", promociones: "Carrusel de promociones" };
const DONDE = { otros: "Sale en la página Catálogo, debajo de los productos del inventario.", destacados: "Sale en la portada, en Destacados.", promociones: "Sale en la portada y en la página Promociones." };

function Formulario({ item, onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState({ seccion: "otros", titulo: "", descripcion: "", precio: "", etiqueta: "", orden: 0, activo: true, ...item, precio: item?.precio ?? "", etiqueta: item?.etiqueta ?? "" });
  const [img, setImg] = useState(item?.imagenUrl ?? null); const [file, setFile] = useState(null);
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value }));
  const setM = (k, m) => (e) => setD((s) => ({ ...s, [k]: m(e.target.value) }));
  async function guardar(e) {
    e.preventDefault(); setErrs({}); setMsg("");
    if (!img && !file) return setMsg("Sube una foto para publicarlo");
    setBusy(true);
    try {
      const body = { ...d, precio: d.precio === "" ? null : Number(d.precio), orden: Number(d.orden) || 0 };
      const r = await api(item ? `/admin/config/catalogo-web/${item.id}` : "/admin/config/catalogo-web", { method: item ? "PUT" : "POST", body });
      const id = item?.id ?? r.data.id;
      if (file) { try { await subirImagen(`/admin/config/catalogo-web/${id}/imagen`, file); } catch (x) { toast(`Se guardó, pero la foto no se subió: ${x.message}`, "bad"); onSaved(); return; } }
      toast(item ? "Actualizado correctamente" : "Publicado correctamente"); onSaved();
    } catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title={item ? "Editar publicación" : "Nueva publicación"} onClose={onClose} wide>
      <form className="form-a" onSubmit={guardar}>
        <div className="grid-2">
          <Field label="Dónde se publica" hint={DONDE[d.seccion]}><select value={d.seccion} onChange={set("seccion")}>{Object.entries(SECCIONES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Nombre" error={errs.titulo}><input value={d.titulo} onChange={setM("titulo", maskTexto)} required maxLength={100} /></Field>
        </div>
        <Field label="Descripción" error={errs.descripcion}><textarea rows={3} value={d.descripcion} onChange={setM("descripcion", maskTexto)} maxLength={400} /></Field>
        <div className="grid-2">
          <Field label="Precio (C$)" error={errs.precio} hint="Déjalo vacío si no aplica"><input type="number" min="0" max="10000000" step="0.01" value={d.precio} onChange={set("precio")} /></Field>
          <Field label="Etiqueta en lugar de precio" error={errs.etiqueta} hint="Ej. 2x1, 20 % de descuento"><input value={d.etiqueta} onChange={setM("etiqueta", maskCorto)} maxLength={40} /></Field>
        </div>
        <ImagenCampo label="foto" url={img} onFile={setFile} />
        <FormMsg msg={msg} errs={errs} />
        <div className="form-a__foot"><Button type="submit" busy={busy}>{item ? "Guardar" : "Publicar"}</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

export default function CatalogoWeb() {
  useTitle("Publicar en el sitio");
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/config/catalogo-web");
  const [vista, setVista] = useState(null); const [donde, setDonde] = useState("");
  const fil = useFiltro(data?.filter((i) => !donde || i.seccion === donde), (i) => [i.titulo, i.descripcion, SECCIONES[i.seccion], i.etiqueta, i.precio, i.activo ? "Visible" : "Oculto"]);
  async function borrar(i) {
    if (!(await confirmar(`¿Eliminar "${i.titulo}" del sitio? No se puede deshacer.`))) return;
    try { await api(`/admin/config/catalogo-web/${i.id}`, { method: "DELETE" }); toast("Eliminado correctamente"); reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const accion = useAccion(reload);
  const activar = (i, activo) => accion(`/admin/config/catalogo-web/${i.id}`, { metodo: "PUT",
    cuerpo: { seccion: i.seccion, titulo: i.titulo, descripcion: i.descripcion ?? "", precio: i.precio, etiqueta: i.etiqueta ?? "", orden: i.orden, activo },
    ...(!activo && { pregunta: `¿Anular "${i.titulo}"? Dejará de verse en el sitio.` }), hecho: activo ? "Activado correctamente" : "Anulado correctamente" });
  return (
    <>
      <PageHead title="Publicar en el sitio" sub="Sube al catálogo o a los carruseles de la portada. Los productos del inventario ya salen solos en el catálogo."><Button onClick={() => setVista({})}>Nueva publicación</Button></PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data?.length > 0 && <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /><Field label="Dónde"><select value={donde} onChange={(e) => setDonde(e.target.value)}><option value="">Todo</option>{Object.entries(SECCIONES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>}
      {data && (data.length === 0 ? <Empty title="Aún no hay publicaciones"><Button onClick={() => setVista({})}>Hacer la primera</Button></Empty> : fil.visibles.length === 0 ? <Empty title="Ninguna publicación coincide" /> : (
        <div className="scroll-x"><table className="table"><thead><tr><th>Foto</th><th>Nombre</th><th>Dónde</th><th className="r">Precio</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{fil.visibles.map((i) => (
            <tr key={i.id}><td>{i.imagenUrl ? <Foto className="thumb" src={i.imagenUrl} alt={i.titulo} /> : <span className="thumb thumb--empty" />}</td><td>{i.titulo}<small className="sub">{i.descripcion}</small></td><td>{SECCIONES[i.seccion]}</td>
              <td className="r num">{i.etiqueta || (i.precio != null ? money(i.precio) : "")}</td><td>{i.activo ? <Badge tone="ok">Visible</Badge> : <Badge>Oculto</Badge>}</td>
              <td className="acts"><Acciones anulado={!i.activo} onEditar={() => setVista({ item: i })} onAnular={() => activar(i, false)} onActivar={() => activar(i, true)} />{!i.activo && <Button variant="ghost" onClick={() => borrar(i)}>Eliminar</Button>}</td></tr>))}</tbody></table></div>))}
      {vista && <Formulario item={vista.item} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); }} />}
    </>
  );
}
