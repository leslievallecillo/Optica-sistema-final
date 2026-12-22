import { Link, useParams } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import { formatPrice, GENDERS, prettyModel } from "../lib/format.js";
import ProductCard from "../components/ProductCard.jsx";
import InquiryForm from "../components/InquiryForm.jsx";
import { Loading, ErrorNote } from "../components/State.jsx";
import LensMark from "../components/LensMark.jsx";
import { Icon, waLink } from "../components/Icons.jsx";
import { useNegocio } from "../lib/store.js";
import AddToCart from "../components/AddToCart.jsx";
import NotFound from "./NotFound.jsx";

export default function Product() {
  const { slug } = useParams();
  const negocio = useNegocio();
  const { data: p, extra: related, error, loading } = useApi(`/catalog/products/${encodeURIComponent(slug)}`);
  useTitle(p?.name);

  if (loading) return <section className="page"><div className="container"><Loading /></div></section>;
  if (error?.status === 404) return <NotFound />;
  if (error) return <section className="page"><div className="container"><ErrorNote error={error} /></div></section>;

  const specs = [
    ["Categoría", p.category],
    ["Código", p.slug],
    ["Disponibilidad", p.inStock ? "Disponible" : "Sin existencias"],
    ["Material", p.material],
    ["Forma", p.shape],
    ["Color", p.color],
    ["Para", GENDERS[p.gender]],
  ].filter(([, v]) => v);

  return (
    <>
      <section className="page">
        <div className="container">
          <p className="crumbs"><Link to="/">Inicio</Link> / <Link to="/catalogo">Catálogo</Link> / <Link to={`/catalogo?category=${p.categorySlug}`}>{p.category}</Link></p>
          <div className="product">
            <div className="product__media">{p.imageUrl ? <img src={p.imageUrl} alt={prettyModel(p.name)} decoding="async" /> : <LensMark />}</div>
            <div className="product__info">
              <p className={`stockbadge ${p.inStock ? "is-in" : "is-out"}`}>{p.inStock ? "Disponible" : "Sin existencias"}</p>
              <h1 className="product__name">{prettyModel(p.name)}</h1>
              <p className="product__price num">{formatPrice(p.price) ?? "Consultar precio"}</p>
              {p.description && <p className="lead">{p.description}</p>}
              <div className="actions">
                <AddToCart product={p} solid />
                {negocio?.whatsapp && <a className="btn btn--ghost" href={waLink(negocio.whatsapp, `Hola, quisiera información sobre ${prettyModel(p.name)} (${p.slug}).`)} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={18} />Consultar por WhatsApp</a>}
                <a className={negocio?.whatsapp ? "btn btn--ghost" : "btn"} href="#consulta">Enviar una consulta</a>
              </div>
              <table className="specs">
                <caption className="visually-hidden">Características de {p.name}</caption>
                <tbody>{specs.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--tint" id="consulta">
        <div className="container visit">
          <div className="visit__text">
            <h2>¿Te interesa?</h2>
            <p className="lead">Cuéntanos y te decimos si hay disponibilidad.</p>
          </div>
          <InquiryForm productSlug={p.slug} productName={prettyModel(p.name)} />
        </div>
      </section>

      {related?.length > 0 && (
        <section className="section">
          <div className="container">
            <h2>Más en {p.category.toLowerCase()}</h2>
            <ul className="grid grid--three">
              {related.map((r) => <li key={r.slug}><ProductCard product={r} /></li>)}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
