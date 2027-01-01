import { Link } from "react-router-dom";
import PageHead from "../components/PageHead.jsx";
import { FOTOS_OPTICA } from "../components/Galeria.jsx";
import { useApi, useTitle } from "../lib/hooks.js";
import { useNegocio } from "../lib/store.js";
import { Loading, ErrorNote } from "../components/State.jsx";
import PromoLente from "../components/PromoLente.jsx";

export default function Promotions() {
  useTitle("Promociones");
  const n = useNegocio();
  const { data, error, loading } = useApi("/web-catalog");
  const promos = data?.filter((i) => i.section === "promociones");
  return (
    <section className="page page--hero">
      <PageHead titulo="Promociones" color="pizarra" foto={FOTOS_OPTICA.monturas.src} alt={FOTOS_OPTICA.monturas.alt} pos={FOTOS_OPTICA.monturas.pos}
        acciones={<Link to="/catalogo" className="btn">Ver el catálogo</Link>}>
        Lo que está vigente hoy en la óptica. Pregunta por cualquiera antes de venir.
      </PageHead>
      <div className="container ini">
        {loading && <Loading />}
        {error && <ErrorNote error={error} />}
        {promos?.length === 0 && <p className="state">Por ahora no hay promociones vigentes. Escríbenos y te contamos las novedades.</p>}
        {promos?.length > 0 && <ul className="ofertas ofertas--fijas ofertas--pagina">{promos.map((i) => <li key={i.id}><PromoLente item={i} whatsapp={n?.whatsapp} /></li>)}</ul>}
      </div>
    </section>
  );
}
