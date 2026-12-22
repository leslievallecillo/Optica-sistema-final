import { Link } from "react-router-dom";
import { formatPrice, prettyModel } from "../lib/format.js";
import LensMark from "./LensMark.jsx";
import AddToCart from "./AddToCart.jsx";

export default function ProductCard({ product: p }) {
  return (
    <article className="pcard">
      <Link to={`/catalogo/${p.slug}`} className="pcard__link">
        <div className="pcard__media">
          {p.imageUrl ? <img className="pcard__img" src={p.imageUrl} alt={prettyModel(p.name)} loading="lazy" decoding="async" width="480" height="480" /> : <LensMark />}
          {!p.inStock && <span className="pcard__badge">Agotado</span>}
        </div>
        <h3 className="pcard__name">{prettyModel(p.name)}</h3>
        <p className="pcard__price num">{formatPrice(p.price) ?? "Consultar precio"}</p>
      </Link>
      <AddToCart product={p} className="pcard__btn" />
    </article>
  );
}
