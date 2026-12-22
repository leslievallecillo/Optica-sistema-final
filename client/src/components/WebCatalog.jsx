import { Link } from "react-router-dom";
import { formatPrice } from "../lib/format.js";

const TITULOS = { destacados: "Los más destacados", promociones: "Promociones especiales", otros: "Otros productos" };

// Piezas del catálogo web que la óptica administra (con imagen, precio o etiqueta).
export function PromoCard({ item }) {
  const tag = item.label || formatPrice(item.price);
  return (
    <li className="promo">
      {item.imageUrl ? <img className="promo__img" src={item.imageUrl} alt="" loading="lazy" /> : <div className="promo__img" aria-hidden="true" />}
      <div className="promo__body">
        {tag && <p className="promo__tag num">{tag}</p>}
        <h3 className="promo__title">{item.title}</h3>
        {item.description && <p className="promo__text">{item.description}</p>}
      </div>
    </li>
  );
}

export default function WebCatalog({ items, only, limit }) {
  const secciones = (only ? [only] : Object.keys(TITULOS)).map((s) => [s, items.filter((i) => i.section === s)]).filter(([, l]) => l.length);
  return secciones.map(([s, list]) => (
    <section key={s} className="section">
      <div className="container">
        <div className="split-head"><h2>{TITULOS[s]}</h2>{limit && s === "promociones" && list.length > limit && <Link to="/promociones" className="link">Ver todas</Link>}</div>
        <ul className="promos">{(limit ? list.slice(0, limit) : list).map((i) => <PromoCard key={i.id} item={i} />)}</ul>
      </div>
    </section>
  ));
}
