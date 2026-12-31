import { waLink } from "./Icons.jsx";
import { formatPrice } from "../lib/format.js";

// Tarjeta de lo que la óptica publica desde el sistema (con foto, precio o etiqueta).
export function PromoCard({ item, destacada = false, whatsapp, as: Tag = "li" }) {
  const tag = item.label || formatPrice(item.price);
  return (
    <Tag className={`promo${destacada ? " promo--top" : ""}`}>
      <div className="promo__media">
        {item.imageUrl ? <img className="promo__img" src={item.imageUrl} alt="" loading="lazy" /> : <div className="promo__img" aria-hidden="true" />}
        {tag && <p className="promo__tag num">{tag}</p>}
      </div>
      <div className="promo__body">
        <h3 className="promo__title">{item.title}</h3>
        {item.description && <p className="promo__text">{item.description}</p>}
        {whatsapp && <a className="promo__ir" href={waLink(whatsapp, `Hola, quisiera información sobre ${item.section === "promociones" ? "la promoción: " : ""}${item.title}`)} target="_blank" rel="noopener noreferrer">Preguntar por WhatsApp <span aria-hidden="true">→</span></a>}
      </div>
    </Tag>
  );
}
