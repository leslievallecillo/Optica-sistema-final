import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useNegocio } from "../lib/store.js";
import Logo from "./Logo.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import { Icon } from "./Icons.jsx";

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef(null);
  const { pathname } = useLocation();
  const nav = useNavigate();
  const n = useNegocio();
  useEffect(() => { setOpen(false); setBuscando(false); }, [pathname]);
  const [bajo, setBajo] = useState(false);
  useEffect(() => {
    const f = () => setBajo(window.scrollY > 24);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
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
      <div className="bar" data-scrolled={bajo}>
        <div className="container bar__in">
          <Link to="/" className="brand" aria-label={`${n?.business_name || "Óptica 2020"}, inicio`}>
            <Logo size={42} priority /><span>{n?.business_name || "Óptica 2020"}</span>
          </Link>
          <div className="bar__left">
            <nav id="menu" className="bar__menu" data-open={open} aria-label="Principal">
              <ul>
                <li><NavLink to="/" end>Inicio</NavLink></li>
                <li><NavLink to="/catalogo">Catálogo</NavLink></li>
                <li><NavLink to="/pedido">Mi pedido</NavLink></li>
                <li><NavLink to="/servicios">Servicios</NavLink></li>
                <li><NavLink to="/promociones">Promociones</NavLink></li>
                <li><NavLink to="/contacto">Contacto</NavLink></li>
                <li className="bar__mcta"><Link to="/contacto" className="btn">Agendar cita</Link></li>
              </ul>
            </nav>
          </div>
          <div className="bar__right">
            <button className="iconbtn" type="button" aria-expanded={buscando} aria-controls="buscador" onClick={() => setBuscando((b) => !b)}>
              <Icon name={buscando ? "close" : "search"} size={22} /><span className="visually-hidden">{buscando ? "Cerrar búsqueda" : "Buscar"}</span>
            </button>
            <ThemeToggle className="iconbtn" />
            <Link to="/contacto" className="btn btn--sm bar__cta">Agendar cita</Link>
            <Link to="/admin" className="iconbtn" title="Acceso del personal" aria-label="Acceso del personal (iniciar sesión)"><Icon name="user" /></Link>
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
