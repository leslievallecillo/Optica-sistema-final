import { nube } from "../lib/nube.js";
import { Link } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import { useNegocio } from "../lib/store.js";
import ProductCard from "../components/ProductCard.jsx";
import Hero3D from "../components/Hero3D.jsx";
import InquiryForm from "../components/InquiryForm.jsx";
import Fill from "../components/Fill.jsx";
import GridSkeleton from "../components/Skeleton.jsx";
import { PromoCard } from "../components/WebCatalog.jsx";
import { formatPrice } from "../lib/format.js";
import { Icon, waLink } from "../components/Icons.jsx";
import Carousel from "../components/Carousel.jsx";
import Reveal from "../components/Reveal.jsx";
import Promo from "../components/Promo.jsx";
import Redes from "../components/Redes.jsx";
import { ErrorNote } from "../components/State.jsx";

// Portada con foto propia, en lugar de las monturas en 3D.
function Portada({ p }) {
  return (
    <section className="portada" style={{ backgroundImage: `linear-gradient(rgb(0 0 0 / ${p.oscuridad}%), rgb(0 0 0 / ${p.oscuridad}%)), url("${p.imagen}")` }}>
      <div className="container">
        <h1>{p.titulo || "Ve mejor, luce mejor"}</h1>
        {p.texto && <p>{p.texto}</p>}
        <div className="actions"><Link to="/catalogo" className="btn">{p.boton || "Ver monturas"}</Link><Link to="/contacto" className="btn btn--ghost">Agendar examen</Link></div>
      </div>
    </section>
  );
}

const ElegidoCuerpo = ({ i }) => (
  <>
    <div className="pick__media">{i.imageUrl && <img src={i.imageUrl} alt="" loading="lazy" decoding="async" />}</div>
    <div className="pick__body">
      <h3>{i.title}</h3>
      {i.description && <p>{i.description}</p>}
      {(i.price != null || i.label) && <p className="pick__price num">{i.label || formatPrice(i.price)}</p>}
      <Link to="/contacto" className="link">Preguntar por este modelo</Link>
    </div>
  </>
);
const Elegido = ({ i }) => <div className="pick"><ElegidoCuerpo i={i} /></div>;

export default function Home() {
  useTitle("");
  const novedades = useApi("/catalog/products?sort=recientes&limit=8");
  const services = useApi("/services");
  const web = useApi("/web-catalog");
  const n = useNegocio();
  const nosotros = [["Misión", n?.mission], ["Visión", n?.vision], ["Compromiso", n?.commitment]].filter(([, t]) => t);

  const mapa = n?.mapEmbed || (n?.address ? `https://www.google.com/maps?q=${encodeURIComponent(`${n.address}, Nicaragua`)}&output=embed` : "");
  const destacados = (services.data ?? []).slice(0, 3);
  const promos = web.data?.filter((i) => i.section === "promociones") ?? [];
  const elegidos = web.data?.filter((i) => i.section === "destacados") ?? [];

  return (
    <>
      {n?.tienda?.portada.modo === "imagen" && n.tienda.portada.imagen ? <Portada p={n.tienda.portada} /> : <Hero3D />}
      <div className="container"><Promo /></div>

      {elegidos.length > 0 && (
        <section className="section">
          <div className="container">
            <Reveal className="split-head"><h2>Destacados</h2></Reveal>
            {elegidos.length > 3
              ? <Carousel label="Destacados" className="carousel--tres">{elegidos.map((i) => <Elegido key={i.id} i={i} />)}</Carousel>
              : <ul className="picks">{elegidos.map((i) => <Reveal as="li" key={i.id} className="pick"><ElegidoCuerpo i={i} /></Reveal>)}</ul>}
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <Reveal className="split-head"><h2>Recién llegados</h2><Link to="/catalogo?sort=recientes" className="link">Ver todo el catálogo</Link></Reveal>
          {novedades.loading && <GridSkeleton />}
          {novedades.error && <ErrorNote error={novedades.error} />}
          {novedades.data && <ul className="grid">{novedades.data.map((p) => <Reveal as="li" key={p.slug}><ProductCard product={p} /></Reveal>)}</ul>}
        </div>
      </section>

      {destacados.length > 0 && (
        <section className="section section--tint" aria-labelledby="care-t">
          <div className="container care__in">
            <div className="care__head">
              <h2 id="care-t">Cuidamos tu vista antes y después de la compra</h2>
              <Link to="/servicios" className="link">Todos los servicios</Link>
            </div>
            <ul className="care__list">
              {destacados.map((s) => (
                <Reveal as="li" key={s.slug}><h3>{s.name}</h3><p>{s.summary}</p></Reveal>
              ))}
            </ul>
          </div>
        </section>
      )}

      {promos.length > 0 && (
        <section className="section" aria-labelledby="deals-t">
          <div className="container">
            <Reveal className="split-head"><h2 id="deals-t">Promociones</h2><Link to="/promociones" className="link">Ver todas</Link></Reveal>
            {promos.length > 3
              ? <Carousel label="Promociones" className="carousel--tres">{promos.map((i) => <PromoCard key={i.id} item={i} as="div" />)}</Carousel>
              : <ul className="deals__list">{promos.map((i) => <PromoCard key={i.id} item={i} />)}</ul>}
          </div>
        </section>
      )}

      {nosotros.length > 0 && (
        <section className="section">
          <div className="container about3">
            <Reveal className="about3__photo">
              <img src={n?.aboutImage || nube("/img/optica/monturas.webp")} alt="Pared de monturas en exhibición en la óptica" style={{ objectPosition: "30% 50%" }} loading="lazy" decoding="async" width="900" height="1350" />
            </Reveal>
            <Reveal className="about3__text" delay={120}>
              <h2>Nosotros</h2>
              {n?.tagline && <p className="about3__intro">{n.tagline}</p>}
              <ul className="about3__list">
                {nosotros.map(([t, x]) => (
                  <li key={t}><div><h3>{t}</h3><p>{x}</p></div></li>
                ))}
              </ul>
              <Link to="/servicios" className="btn btn--sm">Conocer los servicios</Link>
            </Reveal>
          </div>
        </section>
      )}

      <section className="book">
        <div className="book__in">
          <Reveal className="book__text">
            <h2>Agenda tu examen visual</h2>
            <p>Dinos qué día te queda mejor y te confirmamos la hora. El examen lo hace un optometrista en la óptica.</p>
            <div className="actions">
              <Link to="/contacto" className="btn">Agendar cita</Link>
              {n?.whatsapp && <a className="btn btn--inv" href={waLink(n.whatsapp, "Hola, quisiera agendar una cita.")} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}
            </div>
          </Reveal>
          <figure className="book__foto">
            <img src={nube("/img/optica/caja-de-pruebas.webp")} alt="Caja de lentes de prueba para el examen visual" loading="lazy" decoding="async" width="851" height="1035" />
          </figure>
        </div>
      </section>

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
