import { Link } from "react-router-dom";
import { useNegocio } from "../lib/store.js";

// Banner de campaña que se activa desde el sistema (Personalizar tienda).
export default function Promo() {
  const b = useNegocio()?.tienda?.banner;
  if (!b?.activo || !b.titulo) return null;
  return (
    <aside className="banner">
      {b.imagen && <img src={b.imagen} alt="" loading="lazy" decoding="async" />}
      <div><h2>{b.titulo}</h2>{b.texto && <p>{b.texto}</p>}</div>
      {b.enlace && <Link to={b.enlace} className="btn">{b.boton || "Ver más"}</Link>}
    </aside>
  );
}
