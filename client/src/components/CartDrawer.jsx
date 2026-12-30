import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { cart, useCart, MAX_POR_PRODUCTO } from "../lib/cart.js";
import { useNegocio } from "../lib/store.js";
import { formatPrice, prettyModel } from "../lib/format.js";
import { maskLetras } from "../lib/validar.js";
import { Icon, waLink } from "./Icons.jsx";

const money = (n) => formatPrice(n) ?? "";

// Arma el texto del pedido que se manda por WhatsApp.
export function mensajePedido(items, nombre) {
  const lineas = items.map((i) => `• ${i.qty} x ${prettyModel(i.name)} (${i.slug})${i.extra ? ` con ${i.extra}` : ""} ${i.price != null ? `- ${money(i.price * i.qty)}` : "- precio por confirmar"}`);
  const conPrecio = items.filter((i) => i.price != null);
  const total = conPrecio.reduce((s, i) => s + i.price * i.qty, 0);
  const sinPrecio = items.length - conPrecio.length;
  return [
    "Hola, quisiera hacer este pedido:", "", ...lineas, "",
    conPrecio.length ? `Total estimado: ${money(total)}${sinPrecio ? ` (más ${sinPrecio} ${sinPrecio === 1 ? "producto" : "productos"} sin precio)` : ""}` : "Total: por confirmar",
    nombre.trim() ? `A nombre de: ${nombre.trim()}` : "", "", "¿Me confirman disponibilidad y cómo retirarlo?",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

export default function CartDrawer() {
  const { items, abierto, cuenta } = useCart();
  const n = useNegocio();
  const [nombre, setNombre] = useState("");
  const cierre = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const onKey = (e) => { if (e.key === "Escape") cart.abrir(false); };
    window.addEventListener("keydown", onKey);
    cierre.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [abierto]);
  if (!abierto) return null;
  const total = items.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0);
  const sinPrecio = items.some((i) => i.price == null);
  const href = n?.whatsapp && items.length ? waLink(n.whatsapp, mensajePedido(items, nombre)) : null;

  return (
    <div className="cartwrap">
      <button type="button" className="cartwrap__veil" aria-label="Cerrar carrito" onClick={() => cart.abrir(false)} tabIndex={-1} />
      <aside className="cart" role="dialog" aria-modal="true" aria-label="Carrito de compras">
        <header className="cart__head">
          <h2>Tu pedido <span className="num">({cuenta})</span></h2>
          <button ref={cierre} type="button" className="iconbtn" onClick={() => cart.abrir(false)}><Icon name="close" size={22} /><span className="visually-hidden">Cerrar</span></button>
        </header>
        {items.length === 0 ? (
          <div className="cart__empty"><p>Tu carrito está vacío.</p><Link to="/catalogo" className="btn" onClick={() => cart.abrir(false)}>Ver el catálogo</Link></div>
        ) : (
          <>
            <ul className="cart__list">
              {items.map((i) => (
                <li key={i.key ?? i.slug} className="cline">
                  <div className="cline__img">{i.imageUrl ? <img src={i.imageUrl} alt="" width="72" height="72" /> : <Icon name="glasses" size={28} />}</div>
                  <div className="cline__info">
                    <Link to={`/catalogo/${i.slug}`} onClick={() => cart.abrir(false)}>{prettyModel(i.name)}</Link>
                    {i.extra && <small>{i.extra}</small>}
                    <span className="num">{i.price != null ? money(i.price) : "Precio por confirmar"}</span>
                    <div className="qty" role="group" aria-label={`Cantidad de ${prettyModel(i.name)}`}>
                      <button type="button" onClick={() => cart.cambiar(i.key ?? i.slug, i.qty - 1)} aria-label="Quitar uno">−</button>
                      <span className="num" aria-live="polite">{i.qty}</span>
                      <button type="button" onClick={() => cart.cambiar(i.key ?? i.slug, i.qty + 1)} disabled={i.qty >= MAX_POR_PRODUCTO} aria-label="Agregar uno">+</button>
                    </div>
                  </div>
                  <button type="button" className="cline__x" onClick={() => cart.quitar(i.key ?? i.slug)}>Quitar</button>
                </li>
              ))}
            </ul>
            <footer className="cart__foot">
              <label className="field"><span className="field__label">Tu nombre (opcional)</span>
                <input value={nombre} onChange={(e) => setNombre(maskLetras(e.target.value))} maxLength={80} autoComplete="name" /></label>
              <p className="cart__total"><span>Total estimado</span><strong className="num">{total > 0 ? money(total) : "Por confirmar"}</strong></p>
              {sinPrecio && <p className="cart__note">Algunos productos no tienen precio publicado: te lo confirmamos por WhatsApp.</p>}
              {href ? <a className="btn btn--wa" href={href} target="_blank" rel="noopener noreferrer">Enviar pedido por WhatsApp</a>
                : <p className="cart__note">El número de WhatsApp de la óptica aún no está configurado.</p>}
              <button type="button" className="cart__clear" onClick={() => cart.vaciar()}>Vaciar carrito</button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
