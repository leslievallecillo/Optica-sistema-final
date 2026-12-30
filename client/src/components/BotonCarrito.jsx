import { cart, useCart } from "../lib/cart.js";
import { formatPrice } from "../lib/format.js";
import { Icon } from "./Icons.jsx";

export default function BotonCarrito({ precios }) {
  const { items, cuenta } = useCart();
  if (!cuenta) return null;
  const total = items.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0);
  return (
    <button type="button" className="btn cartbtn" onClick={() => cart.abrir(true)}>
      <Icon name="bag" size={20} />Mi pedido · {cuenta}{precios && total > 0 ? ` · ${formatPrice(total)}` : ""}
    </button>
  );
}
