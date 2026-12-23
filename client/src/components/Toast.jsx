import { useEffect } from "react";
import { cart, useCart } from "../lib/cart.js";
import { prettyModel } from "../lib/format.js";
import { Icon } from "./Icons.jsx";

// Confirmación breve al agregar un producto al carrito.
export default function Toast() {
  const { aviso } = useCart();
  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(cart.cerrarAviso, 3500);
    return () => clearTimeout(t);
  }, [aviso]);
  return (
    <div className="toast-zone" role="status">
      {aviso && (
        <div className="toast" key={aviso.id}>
          {aviso.imageUrl ? <img src={aviso.imageUrl} alt="" width="48" height="48" /> : <Icon name="glasses" size={28} />}
          <p><strong>{prettyModel(aviso.name)}</strong><span>Agregado a tu pedido</span></p>
          <button type="button" onClick={() => cart.abrir(true)}>Ver pedido</button>
        </div>
      )}
    </div>
  );
}
