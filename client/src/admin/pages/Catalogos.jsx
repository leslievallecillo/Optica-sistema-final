import { useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { Badge, Button, Empty, ErrorBox, Field, Modal, PageHead, Skeleton, erroresDe, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";

const TIPOS = {
  categorias: { titulo: "Categorías", sub: "Agrupan los productos del inventario y del catálogo web.", singular: "categoría", extra: true },
  "tipos-documento": { titulo: "Tipos de documento", sub: "Recibo, factura u otros comprobantes que se emiten en una venta.", singular: "tipo de documento" },
  "tipos-pago": { titulo: "Tipos de pago", sub: "Formas de pago que se pueden registrar al cobrar.", singular: "tipo de pago" },
};

function Formulario({ cfg, tipo, item, onClose, onSaved }) {
  const toast = useToast();
  const [nombre, setNombre] = useState(item?.nombre ?? ""); const [activo, setActivo] = useState(item?.activo ?? true);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api(item ? `/admin/config/${tipo}/${item.id}` : `/admin/config/${tipo}`, { method: item ? "PUT" : "POST", body: { nombre, activo } }); toast("Guardado"); onSaved(); }
    catch (x) { setErr(erroresDe(x).nombre ?? x.message); setBusy(false); }
  }
  return (
    <Modal title={item ? `Editar ${cfg.singular}` : `Nueva ${cfg.singular}`} onClose={onClose}>
      <form className="form-a" onSubmit={guardar}>
        <Field label="Nombre" error={err}><input value={nombre} onChange={(e) => setNombre(maskTexto(e.target.value))} required minLength={2} maxLength={80} autoFocus /></Field>
        {item && <label className="check"><input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Activo</label>}
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

export default function Catalogos({ tipo }) {
  const cfg = TIPOS[tipo];
  useTitle(cfg.titulo);
  const { data, error, loading, reload } = useApi(`/admin/config/${tipo}`);
  const [vista, setVista] = useState(null);
  return (
    <>
      <PageHead title={cfg.titulo} sub={cfg.sub}><Button onClick={() => setVista({})}>Nueva {cfg.singular}</Button></PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="Aún no hay registros" /> : (
        <table className="table"><thead><tr><th>Nombre</th>{cfg.extra && <th className="r">Productos</th>}<th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data.map((d) => (
            <tr key={d.id}><td>{d.nombre}</td>{cfg.extra && <td className="r num">{d.productos}</td>}<td>{d.activo ? <Badge tone="ok">Activo</Badge> : <Badge tone="bad">Inactivo</Badge>}</td>
              <td className="acts"><Button variant="ghost" onClick={() => setVista({ item: d })}>Editar</Button></td></tr>))}</tbody></table>))}
      {vista && <Formulario cfg={cfg} tipo={tipo} item={vista.item} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); }} />}
    </>
  );
}
