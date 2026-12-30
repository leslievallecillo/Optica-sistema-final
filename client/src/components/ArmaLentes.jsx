import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cart } from "../lib/cart.js";
import { useApi } from "../lib/hooks.js";
import { formatPrice, prettyModel } from "../lib/format.js";

// "Arma tus lentes": montura + tipo de lente + material + tratamiento, con el total estimado.
export default function ArmaLentes({ producto, precios, onClose }) {
  const { data, error } = useApi("/lentes");
  const [tipo, setTipo] = useState(""); const [material, setMaterial] = useState(""); const [trat, setTrat] = useState("");
  const dlg = useRef(null);
  useEffect(() => { dlg.current?.showModal(); }, []);

  const t = data?.tipos.find((x) => x.codigo === tipo);
  const m = t && (data.materiales.find((x) => x.codigo === material) ?? data.materiales[0]);
  const tr = t && data.tratamientos.find((x) => String(x.id) === trat);
  const total = (producto.price ?? 0) + (t ? t.precio + (m?.precio ?? 0) + (tr?.precio ?? 0) : 0);
  const mas = (v) => (precios && v > 0 ? ` (+ ${formatPrice(v)})` : "");

  function agregar() {
    const extra = t ? [`lentes ${t.nombre}`, m?.nombre, tr?.nombre].filter(Boolean).join(", ") : "";
    cart.agregar({ ...producto, key: t ? `${producto.slug}|${t.codigo}|${m?.codigo}|${tr?.id ?? ""}` : producto.slug, extra, price: producto.price == null ? null : total });
    onClose();
  }

  return createPortal(
    <dialog ref={dlg} className="arma" onClose={onClose} aria-label="Arma tus lentes">
      <h2>{prettyModel(producto.name)}</h2>
      <p>¿Le ponemos lentes a tu medida?</p>
      {error && <p role="alert">No pudimos cargar las opciones. Puedes agregar solo la montura.</p>}
      {data && <>
        <label className="field"><span className="field__label">Tipo de lente</span>
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Solo la montura</option>{data.tipos.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}{mas(x.precio)}</option>)}</select></label>
        {t && <>
          <label className="field"><span className="field__label">Material</span>
            <select value={m?.codigo} onChange={(e) => setMaterial(e.target.value)}>{data.materiales.map((x) => <option key={x.codigo} value={x.codigo}>{x.nombre}{mas(x.precio)}</option>)}</select></label>
          <label className="field"><span className="field__label">Tratamiento</span>
            <select value={trat} onChange={(e) => setTrat(e.target.value)}><option value="">Ninguno</option>{data.tratamientos.filter((x) => !/^ninguno/i.test(x.nombre)).map((x) => <option key={x.id} value={x.id}>{x.nombre}{mas(x.precio)}</option>)}</select></label>
          <p className="arma__nota">Precio estimado: se confirma con tu receta. Si no tienes una reciente, agenda tu examen.</p>
        </>}
      </>}
      <div className="arma__pie">
        <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn" onClick={agregar}>Agregar{precios && producto.price != null ? ` · ${formatPrice(total)}` : ""}</button>
      </div>
    </dialog>, document.querySelector(".site") ?? document.body);
}
