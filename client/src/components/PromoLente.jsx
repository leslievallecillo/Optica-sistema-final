import { Link } from "react-router-dom";
import { formatPrice } from "../lib/format.js";
import { waLink } from "./Icons.jsx";

// Promoción: la oferta en grande sobre un color del banner y la foto vista a través de un lente.
// Con `whatsapp` abre el chat para preguntar por ella; sin él, lleva a la página de promociones.
export default function PromoLente({ item, whatsapp }) {
  const oferta = item.label || formatPrice(item.price);
  const cuerpo = (
    <>
      {item.imageUrl && <img className="oferta__lente" src={item.imageUrl} alt="" loading="lazy" decoding="async" width="400" height="400" draggable="false" />}
      <span className="oferta__txt">
        {oferta && <strong className={`oferta__cifra num${oferta.length > 7 ? " oferta__cifra--larga" : ""}`}>{oferta}</strong>}
        <span className="oferta__titulo">{item.title}</span>
        {item.description && <span className="oferta__nota">{item.description}</span>}
        {whatsapp && <span className="oferta__ir">Preguntar por WhatsApp</span>}
      </span>
    </>
  );
  return whatsapp
    ? <a href={waLink(whatsapp, `Hola, quisiera información sobre la promoción: ${item.title}`)} target="_blank" rel="noopener noreferrer" className="oferta">{cuerpo}</a>
    : <Link to="/promociones" className="oferta" draggable="false">{cuerpo}</Link>;
}
