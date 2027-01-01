import { Link } from "react-router-dom";
import { formatPrice, prettyModel } from "../lib/format.js";
import { nube, rutaOriginal } from "../lib/nube.js";
import { useNegocio } from "../lib/store.js";
import LensMark from "./LensMark.jsx";

// Las fotos incluidas en el proyecto tienen una copia liviana de 440 px; las que sube la óptica se usan tal cual.
const liviana = (url) => {
  const ruta = rutaOriginal(url);
  return ruta.startsWith("/img/catalogo/") ? `${nube(ruta.replace("/catalogo/", "/catalogo/s/"))} 440w, ${url} 900w` : undefined;
};

// Producto en vitrina: la foto manda y los datos van debajo, sin caja. Solo presenta: lleva a la ficha, no vende en línea.
export default function ProductCard({ product: p, grande = false, priority = false, categoria = false }) {
  const ver = useNegocio()?.tienda?.catalogo;
  return (
    <Link to={`/catalogo/${p.slug}`} className="nov" draggable="false">
      <div className="nov__foto">
        {p.imageUrl
          ? <img src={p.imageUrl} srcSet={liviana(p.imageUrl)} sizes={grande ? "(min-width: 900px) 48vw, 94vw" : "(min-width: 900px) 25vw, 46vw"} alt="" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" width="600" height="600" draggable="false" />
          : <LensMark />}
        {!p.inStock && <span className="nov__agotado">Agotado</span>}
      </div>
      <div className="nov__datos">
        <h3>{prettyModel(p.name)}</h3>
        {categoria && p.category && ver?.categoria !== false && <span>{p.category}</span>}
        <span className="num">{(ver?.precios !== false && formatPrice(p.price)) || "Consultar precio"}</span>
      </div>
    </Link>
  );
}
