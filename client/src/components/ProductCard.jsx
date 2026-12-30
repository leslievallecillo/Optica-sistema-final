import { nube, rutaOriginal } from "../lib/nube.js";
import { Link } from "react-router-dom";
import { formatPrice, prettyModel } from "../lib/format.js";
import LensMark from "./LensMark.jsx";
import BotonPedido from "./BotonPedido.jsx";
import { useNegocio } from "../lib/store.js";

// Las fotos incluidas en el proyecto tienen una copia liviana para las tarjetas; las que sube la óptica se usan tal cual.
const ligera = (url) => (rutaOriginal(url).startsWith("/img/catalogo/") ? { srcSet: `${nube(rutaOriginal(url).replace("/catalogo/", "/catalogo/s/"))} 440w, ${url} 900w`, sizes: "(min-width: 1280px) 300px, (min-width: 768px) 30vw, 46vw" } : {});

export default function ProductCard({ product: p, priority = false }) {
  const ver = useNegocio()?.tienda?.catalogo;
  return (
    <article className="pcard">
      <div className="pcard__frame">
        <Link to={`/catalogo/${p.slug}`} className="pcard__media" draggable="false" tabIndex={-1} aria-hidden="true">
          {p.imageUrl ? <img className="pcard__img" src={p.imageUrl} {...ligera(p.imageUrl)} alt="" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" width="480" height="600" draggable="false" /> : <LensMark />}
        </Link>
        {!p.inStock && <span className="pcard__badge">Agotado</span>}
      </div>
      <Link to={`/catalogo/${p.slug}`} className="pcard__body" draggable="false">
        {p.category && ver?.categoria !== false && <p className="pcard__cat">{p.category}</p>}
        <h3 className="pcard__name">{prettyModel(p.name)}</h3>
        <span className="pcard__row">
          <span className="pcard__price num">{(ver?.precios !== false && formatPrice(p.price)) || "Consultar precio"}</span>
          <span className="pcard__go" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
        </span>
      </Link>
      {ver?.carrito !== false && p.inStock && <BotonPedido product={p} className="btn--sm pcard__add" />}
    </article>
  );
}
