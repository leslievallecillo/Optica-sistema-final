import { waLink } from "./Icons.jsx";
import { formatPrice } from "../lib/format.js";

// Lo que la óptica publica desde el sistema fuera del inventario (estuches, limpieza, repuestos…).
export function PublicadoCard({ item, whatsapp }) {
  const precio = item.label || formatPrice(item.price);
  return (
    <li className="extra">
      {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" decoding="async" width="400" height="400" />}
      <h3>{item.title}</h3>
      {item.description && <p>{item.description}</p>}
      {precio && <p className="num">{precio}</p>}
      {whatsapp && <a className="link" href={waLink(whatsapp, `Hola, quisiera información sobre ${item.title}`)} target="_blank" rel="noopener noreferrer">Preguntar por WhatsApp</a>}
    </li>
  );
}
