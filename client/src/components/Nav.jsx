import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useNegocio } from "../lib/store.js";
import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import { Icon } from "./Icons.jsx";
import { cart, useCart } from "../lib/cart.js";

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef(null);
  const { pathname } = useLocation();
  const nav = useNavigate();
  const n = useNegocio();
  const { cuenta } = useCart();
  useEffect(() => { setOpen(false); setBuscando(false); }, [pathname]);
  useEffect(() => {
    if (!open && !buscando) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { setOpen(false); setBuscando(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, buscando]);
  useEffect(() => { if (buscando) inputRef.current?.focus(); }, [buscando]);

  function buscar(e) {
    e.preventDefault();
    nav(q.trim() ? `/catalogo?q=${encodeURIComponent(q.trim())}` : "/catalogo");
    setBuscando(false);
  }

  return (
    <header className="site-head">
      <div className="bar">
        <div className="container bar__in">
          <Link to="/" className="brand" aria-label={`${n?.business_name || "Óptica 2020"}, inicio`}>
            <Logo size={52} priority /><span>{n?.business_name || "Óptica 2020"}</span>
          </Link>
          <div className="bar__left">
            <nav id="menu" className="bar__menu" data-open={open} aria-label="Principal">
              <ul>
                <li><NavLink to="/" end>Inicio</NavLink></li>
                <li><NavLink to="/catalogo">Catálogo</NavLink></li>
                <li><NavLink to="/servicios">Servicios</NavLink></li>
                <li><NavLink to="/promociones">Promociones</NavLink></li>
                <li><NavLink to="/contacto">Contacto</NavLink></li>
              </ul>
            </nav>
          </div>
          <div className="bar__right">
            <button className="iconbtn" type="button" aria-expanded={buscando} aria-controls="buscador" onClick={() => setBuscando((b) => !b)}>
              <Icon name={buscando ? "close" : "search"} size={22} /><span className="visually-hidden">{buscando ? "Cerrar búsqueda" : "Buscar"}</span>
            </button>
            <ThemeToggle className="iconbtn" />
            <button type="button" className="iconbtn cartbtn" onClick={() => cart.abrir(true)}>
              <Icon name="bag" size={22} />{cuenta > 0 && <span className="cartbtn__n num">{cuenta}</span>}<span className="visually-hidden">Carrito, {cuenta} {cuenta === 1 ? "producto" : "productos"}</span>
            </button>
            <Link to="/contacto" className="btn btn--sm bar__cta">Agendar cita</Link>
            <button className="iconbtn bar__burger" type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen((o) => !o)}>
              <Icon name={open ? "close" : "menu"} size={24} /><span className="visually-hidden">{open ? "Cerrar menú" : "Abrir menú"}</span>
            </button>
          </div>
        </div>
        {buscando && (
          <form id="buscador" className="searchbar" role="search" onSubmit={buscar}>
            <div className="container searchbar__in">
              <label className="visually-hidden" htmlFor="nav-q">Buscar en el catálogo</label>
              <input id="nav-q" ref={inputRef} type="search" value={q} maxLength={80} placeholder="Busca un aro por nombre o color" onChange={(e) => setQ(e.target.value)} />
              <button type="submit" className="btn">Buscar</button>
            </div>
          </form>
        )}
      </div>
    </header>
  );
}
