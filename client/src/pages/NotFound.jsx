import { Link } from "react-router-dom";
import { useTitle } from "../lib/hooks.js";

export default function NotFound() {
  useTitle("Página no encontrada");
  return (
    <section className="page">
      <div className="container">
        <h1 className="page__title">No encontramos esa página</h1>
        <p className="lead page__lead">Puede que el enlace haya cambiado.</p>
        <div className="actions"><Link to="/catalogo" className="btn">Ir al catálogo</Link></div>
      </div>
    </section>
  );
}
