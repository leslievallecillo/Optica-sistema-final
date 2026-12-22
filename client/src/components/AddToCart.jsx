import { useState } from "react";
import { cart } from "../lib/cart.js";

export default function AddToCart({ product: p, className = "", solid = false, label = "Agregar al carrito" }) {
  const [hecho, setHecho] = useState(false);
  if (!p.inStock) return <span className={`btn btn--off ${className}`} aria-disabled="true">Agotado</span>;
  return (
    <button type="button" className={`btn ${solid ? "" : "btn--ghost"} ${className}`} onClick={() => { cart.agregar({ slug: p.slug, name: p.name, price: p.price, imageUrl: p.imageUrl }); setHecho(true); setTimeout(() => setHecho(false), 1400); }}>
      {hecho ? "Agregado" : label}
    </button>
  );
}
