import { useState } from "react";
import { cart } from "../lib/cart.js";
import { useNegocio } from "../lib/store.js";
import { volarAlCarrito } from "../lib/volar.js";
import ArmaLentes from "./ArmaLentes.jsx";

// Agrega al pedido. En las monturas antes pregunta si quiere lentes (si está activado en Personalizar tienda).
export default function BotonPedido({ product: p, className = "" }) {
  const t = useNegocio()?.tienda?.catalogo;
  const [abierto, setAbierto] = useState(false);
  const conLentes = p.categorySlug === "aros" && t?.lentes !== false;
  const base = { slug: p.slug, name: p.name, price: t?.precios === false ? null : p.price, imageUrl: p.imageUrl };
  return (
    <>
      <button type="button" className={`btn ${className}`} onClick={(e) => { if (conLentes) { setAbierto(true); return; } volarAlCarrito(e.currentTarget); cart.agregar(base); }}>
        {conLentes ? "Elegir lentes" : "+ Agregar"}
      </button>
      {abierto && <ArmaLentes producto={base} precios={t?.precios !== false} onClose={() => setAbierto(false)} />}
    </>
  );
}
