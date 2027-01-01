import { nube } from "../lib/nube.js";
import { Link } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import { useNegocio } from "../lib/store.js";
import ProductCard from "../components/ProductCard.jsx";
import PromoLente from "../components/PromoLente.jsx";
import FotoLentes from "../components/FotoLentes.jsx";
import CartillaVisual from "../components/CartillaVisual.jsx";
import Hero3D from "../components/Hero3D.jsx";
import InquiryForm from "../components/InquiryForm.jsx";
import Fill from "../components/Fill.jsx";
import GridSkeleton from "../components/Skeleton.jsx";
import { formatPrice } from "../lib/format.js";
import { Icon, waLink } from "../components/Icons.jsx";
import Carousel from "../components/Carousel.jsx";
import Reveal from "../components/Reveal.jsx";
import Promo from "../components/Promo.jsx";
import Redes from "../components/Redes.jsx";
import { ErrorNote } from "../components/State.jsx";
import "../styles/inicio.css";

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
  const novedades = useApi("/catalog/products?sort=recientes&limit=5");
  const services = useApi("/services");
  const web = useApi("/web-catalog");
  const n = useNegocio();
  const nosotros = [["Misión", n?.mission], ["Visión", n?.vision], ["Compromiso", n?.commitment]].filter(([, t]) => t);

  const mapa = n?.mapEmbed || (n?.address ? `https://www.google.com/maps?q=${encodeURIComponent(`${n.address}, Nicaragua`)}&output=embed` : "");
  const destacados = (services.data ?? []).slice(0, 3);
  const promos = web.data?.filter((i) => i.section === "promociones") ?? [];
  const nuevos = novedades.data ?? [];
  const total = novedades.meta?.total ?? 0;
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

      <section className="ini" aria-labelledby="nuevos-t">
        <div className="container">
          <div className="ini__cab">
            <h2 id="nuevos-t">Recién llegados</h2>
            <Link to="/catalogo?sort=recientes" className="btn btn--ghost">{total > nuevos.length ? `Ver los ${total} productos` : "Ver el catálogo"}</Link>
          </div>
          {novedades.loading && <GridSkeleton n={4} />}
          {novedades.error && <ErrorNote error={novedades.error} onRetry={novedades.reload} />}
          {nuevos.length > 0 && (
            <ul className={`novs${nuevos.length === 5 ? " novs--mosaico" : ""}`}>
              {nuevos.map((p, i) => <li key={p.slug}><ProductCard product={p} grande={i === 0 && nuevos.length === 5} /></li>)}
            </ul>
          )}
        </div>
      </section>

      {promos.length > 0 && (
        <section className="ini ini--junta" aria-labelledby="deals-t">
          <div className="container">
            <div className="ini__cab"><h2 id="deals-t">Promociones</h2><Link to="/promociones" className="btn btn--ghost">Ver todas</Link></div>
            {promos.length > 3
              ? <Carousel label="Promociones" className="carousel--tres ofertas">{promos.map((i) => <PromoLente key={i.id} item={i} />)}</Carousel>
              : <ul className="ofertas ofertas--fijas">{promos.map((i) => <li key={i.id}><PromoLente item={i} /></li>)}</ul>}
          </div>
        </section>
      )}

      {destacados.length > 0 && (
        <section className="ini ini--tinte" aria-labelledby="care-t">
          <div className="container cuidado">
            <img className="cuidado__foto" src={nube("/img/optica/caja-de-pruebas.webp")} alt="Caja de lentes de prueba para el examen visual" loading="lazy" decoding="async" width="1081" height="850" />
            <div className="cuidado__txt">
              <h2 id="care-t">Cuidamos tu vista antes y después de la compra</h2>
              <ul className="cuidado__lista">
                {destacados.map((s) => <li key={s.slug}><h3>{s.name}</h3><p>{s.summary}</p></li>)}
              </ul>
              <Link to="/servicios" className="btn">Ver los servicios</Link>
            </div>
          </div>
        </section>
      )}

      {nosotros.length > 0 && (
        <section className="ini" aria-labelledby="nos-t">
          <div className="container nos">
            <h2 id="nos-t">Nosotros</h2>
            <FotoLentes src={n?.aboutImage || nube("/img/optica/monturas.webp")} alt="Monturas en exhibición en la óptica" doble={!n?.aboutImage} />
            <dl className="nos__lista">
              {nosotros.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}
            </dl>
          </div>
        </section>
      )}

      <section className="examen" aria-labelledby="examen-t">
        <div className="examen__txt sobre">
          <h2 id="examen-t">Agenda tu examen visual</h2>
          <p>Dinos qué día te queda mejor y te confirmamos la hora. El examen lo hace un optometrista en la óptica.</p>
          <div className="actions">
            <Link to="/contacto" className="btn">Agendar cita</Link>
            {n?.whatsapp && <a className="btn btn--inv" href={waLink(n.whatsapp, "Hola, quisiera agendar una cita.")} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}
          </div>
        </div>
        <CartillaVisual />
      </section>

      <section className="ini" aria-labelledby="visita-t">
        <div className="container visita">
          <div className="visita__txt">
            <h2 id="visita-t">Visítanos</h2>
            <address className="visita__dir"><Fill value={n?.address} empty="Dirección por confirmar" /></address>
            <p><Fill value={n?.hours} empty="Horario por confirmar" /></p>
            <div className="actions">
              {n?.address && <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${n.address}, Nicaragua`)}`} target="_blank" rel="noopener noreferrer"><Icon name="route" size={18} />Cómo llegar</a>}
              {n?.phone && <a className="btn btn--ghost num" href={`tel:${n.phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={18} />{n.phone}</a>}
            </div>
            <Redes n={n} />
          </div>
          <div className="visita__form"><InquiryForm /></div>
          {mapa && (
            <div className="map visita__mapa">
              <iframe title="Ubicación de la óptica en Google Maps" src={mapa} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
            </div>
          )}
        </div>
      </section>
    </>
  );
}
