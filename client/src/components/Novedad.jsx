import { Link } from "react-router-dom";
import { formatPrice, prettyModel } from "../lib/format.js";
import { nube, rutaOriginal } from "../lib/nube.js";
import { useNegocio } from "../lib/store.js";
import LensMark from "./LensMark.jsx";
import BotonPedido from "./BotonPedido.jsx";

// Las fotos incluidas en el proyecto tienen una copia liviana de 440 px; las que sube la óptica se usan tal cual.
const liviana = (url) => {
  const ruta = rutaOriginal(url);
  return ruta.startsWith("/img/catalogo/") ? `${nube(ruta.replace("/catalogo/", "/catalogo/s/"))} 440w, ${url} 900w` : undefined;
};

// Producto recién llegado: la foto manda y los datos van debajo, sin caja. El primero de la lista se muestra en grande.
export default function Novedad({ product: p, grande = false }) {
  const ver = useNegocio()?.tienda?.catalogo;
  const ruta = `/catalogo/${p.slug}`;
  return (
    <article className="nov">
      <Link to={ruta} className="nov__foto" tabIndex={-1} aria-hidden="true">
        {p.imageUrl
          ? <img src={p.imageUrl} srcSet={liviana(p.imageUrl)} sizes={grande ? "(min-width: 900px) 48vw, 94vw" : "(min-width: 900px) 24vw, 46vw"} alt="" loading="lazy" decoding="async" width="600" height="600" />
          : <LensMark />}
        {!p.inStock && <span className="nov__agotado">Agotado</span>}
      </Link>
      <div className="nov__pie">
        <div className="nov__datos">
          <h3><Link to={ruta}>{prettyModel(p.name)}</Link></h3>
          <p className="num">{(ver?.precios !== false && formatPrice(p.price)) || "Consultar precio"}</p>
        </div>
        {ver?.carrito !== false && p.inStock && <BotonPedido product={p} className="btn--sm btn--ghost" />}
      </div>
    </article>
  );
}
