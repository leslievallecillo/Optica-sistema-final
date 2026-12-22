import { Link } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import { useNegocio } from "../lib/store.js";
import ProductCard from "../components/ProductCard.jsx";
import InquiryForm from "../components/InquiryForm.jsx";
import Fill from "../components/Fill.jsx";
import WebCatalog from "../components/WebCatalog.jsx";
import { Icon, waLink } from "../components/Icons.jsx";
import Reveal from "../components/Reveal.jsx";
import Redes from "../components/Redes.jsx";
import { Loading, ErrorNote } from "../components/State.jsx";

export default function Home() {
  useTitle("");
  const novedades = useApi("/catalog/products?sort=recientes&limit=8");
  const categories = useApi("/catalog/categories");
  const services = useApi("/services");
  const web = useApi("/web-catalog");
  const n = useNegocio();
  const nosotros = [["Misión", n?.mission], ["Visión", n?.vision], ["Compromiso", n?.commitment]].filter(([, t]) => t);

  const mapa = n?.mapEmbed || (n?.address ? `https://www.google.com/maps?q=${encodeURIComponent(`${n.address}, Nicaragua`)}&output=embed` : "");
  const destacados = (services.data ?? []).slice(0, 3);
  const ICONOS = ["eye", "shield", "sparkle"];

  return (
    <>
      <section className="hero6">
        <span className="blob blob--a" aria-hidden="true" /><span className="blob blob--b" aria-hidden="true" />
        <div className="container hero6__grid">
          <div className="glass hero6__card">
            <h1>Lentes hechos a tu medida</h1>
            <p className="hero6__lead">Examen visual, monturas y lentes en un solo lugar.</p>
            {categories.data?.length > 0 && (
              <ul className="chips" aria-label="Categorías">
                {categories.data.map((c) => <li key={c.slug}><Link to={`/catalogo?category=${c.slug}`}>{c.name}</Link></li>)}
              </ul>
            )}
            <div className="actions">
              <Link to="/contacto" className="btn">Agendar cita</Link>
              <Link to="/catalogo" className="btn btn--ghost">Ver catálogo</Link>
            </div>
          </div>
          <figure className="hero6__fig">
            <img src={n?.heroImage || "/img/catalogo/p947885.jpg"} alt="Monturas de madera sobre un fondo azul verdoso" fetchPriority="high" width="900" height="709" />
          </figure>
        </div>
      </section>

      {destacados.length > 0 && (
        <Reveal as="section" className="container feats" aria-label="Servicios destacados">
          <ul className="feats__list">
            {destacados.map((s, i) => (
              <li key={s.slug} className="feat">
                <span className="feat__ico"><Icon name={ICONOS[i]} size={24} /></span>
                <div><h2>{s.name}</h2><p>{s.summary}</p></div>
              </li>
            ))}
          </ul>
        </Reveal>
      )}

      <section className="section">
        <div className="container">
          <Reveal className="center-head"><h2>Nuestros productos</h2><Link to="/catalogo?sort=recientes" className="link">Ver todo el catálogo</Link></Reveal>
          {novedades.loading && <Loading />}
          {novedades.error && <ErrorNote error={novedades.error} />}
          {novedades.data && <ul className="grid">{novedades.data.map((p) => <li key={p.slug}><ProductCard product={p} /></li>)}</ul>}
        </div>
      </section>

      {web.data?.length > 0 && <WebCatalog items={web.data.filter((i) => i.section !== "otros")} limit={3} />}

      {nosotros.length > 0 && (
        <section className="section section--tint">
          <div className="container about3">
            <Reveal className="about3__photo">
              <img src={n?.aboutImage || "/img/catalogo/p27353349.jpg"} alt="Monturas sobre un pedestal blanco" loading="lazy" decoding="async" width="900" height="1350" />
            </Reveal>
            <Reveal className="about3__text" delay={120}>
              <h2>Nosotros</h2>
              {n?.tagline && <p className="about3__intro">{n.tagline}</p>}
              <ul className="about3__list">
                {nosotros.map(([t, x], i) => (
                  <li key={t}><span className="feat__ico"><Icon name={["sparkle", "eye", "shield"][i]} size={22} /></span><div><h3>{t}</h3><p>{x}</p></div></li>
                ))}
              </ul>
              <Link to="/servicios" className="btn btn--sm">Conocer los servicios</Link>
            </Reveal>
          </div>
        </section>
      )}

      {n?.whatsapp && (
        <section className="band">
          <div className="container band__in">
            <h2>Agenda tu examen visual</h2>
            <a className="btn btn--light" href={waLink(n.whatsapp, "Hola, quisiera agendar una cita.")} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container visit">
          <Reveal className="visit__text">
            <h2>Visítanos</h2>
            <dl className="facts">
              <div><dt>Dirección</dt><dd><Fill value={n?.address} empty="por confirmar" /></dd></div>
              <div><dt>Horario</dt><dd><Fill value={n?.hours} empty="por confirmar" /></dd></div>
              {n?.phone && <div><dt>Teléfono</dt><dd>{n.phone}</dd></div>}
            </dl>
            <Redes n={n} />
            {mapa && (
              <div className="map">
                <iframe title="Ubicación de la óptica en Google Maps" src={mapa} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
              </div>
            )}
            {n?.address && <a className="btn btn--sm btn--ghost" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${n.address}, Nicaragua`)}`} target="_blank" rel="noopener noreferrer"><Icon name="route" size={16} />Cómo llegar</a>}
          </Reveal>
          <Reveal delay={120}><InquiryForm /></Reveal>
        </div>
      </section>
    </>
  );
}
