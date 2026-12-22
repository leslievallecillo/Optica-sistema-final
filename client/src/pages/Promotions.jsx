import { Link } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import { Loading, ErrorNote } from "../components/State.jsx";
import { PromoCard } from "../components/WebCatalog.jsx";

export default function Promotions() {
  useTitle("Promociones");
  const { data, error, loading } = useApi("/web-catalog");
  const promos = data?.filter((i) => i.section === "promociones");
  return (
    <section className="page">
      <div className="container">
        <h1 className="page__title">Promociones</h1>
        {loading && <Loading />}
        {error && <ErrorNote error={error} />}
        {promos?.length === 0 && <p>Por ahora no hay promociones vigentes. Escríbenos y te contamos las novedades.</p>}
        {promos?.length > 0 && <ul className="promos">{promos.map((i) => <PromoCard key={i.id} item={i} />)}</ul>}
        <div className="actions page__action">
          <Link to="/catalogo" className="btn">Ver el catálogo</Link>
        </div>
      </div>
    </section>
  );
}
