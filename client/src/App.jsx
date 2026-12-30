import { lazy, Suspense, useEffect } from "react";
import { Link, Routes, Route, useLocation } from "react-router-dom";
import { useNegocio } from "./lib/store.js";
import Nav from "./components/Nav.jsx";
import Footer from "./components/Footer.jsx";
import WhatsAppFab from "./components/WhatsAppFab.jsx";
import Home from "./pages/Home.jsx";
import Catalog from "./pages/Catalog.jsx";
import Product from "./pages/Product.jsx";
import Services from "./pages/Services.jsx";
import Promotions from "./pages/Promotions.jsx";
import Contact from "./pages/Contact.jsx";
import NotFound from "./pages/NotFound.jsx";
import Seguimiento from "./pages/Seguimiento.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import BotonCarrito from "./components/BotonCarrito.jsx";
import Toast from "./components/Toast.jsx";

const AdminApp = lazy(() => import("./admin/AdminApp.jsx"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [pathname]);
  return null;
}

// Aplica lo elegido en el sistema (Configuración > Personalizar tienda): color, botones, columnas y datos para buscadores.
function usePersonalizado(t, pathname) {
  useEffect(() => {
    if (!t || pathname !== "/") return;
    if (t.seo.titulo) document.title = t.seo.titulo;
    if (t.seo.descripcion) document.querySelector('meta[name="description"]')?.setAttribute("content", t.seo.descripcion);
  }, [t, pathname]);
  if (!t) return {};
  const vars = { "--foto-ratio": t.catalogo.proporcion, "--cols": t.catalogo.columnas };
  if (t.color) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(t.color.slice(i, i + 2), 16));
    Object.assign(vars, { "--color-accent": t.color, "--color-accent-strong": `color-mix(in oklab, ${t.color} 82%, black)`, "--color-accent-ink": r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#14110d" : "#ffffff" });
  }
  return vars;
}

function Public() {
  const { pathname } = useLocation();
  const t = useNegocio()?.tienda;
  const style = usePersonalizado(t, pathname);
  return (
    <div className={`site site--${t?.botones ?? "pastilla"}${t?.color ? " site--color" : ""}`} style={style}>
      <a className="skip" href="#main">Saltar al contenido</a>
      <ScrollToTop />
      {t?.anuncio.activo && t.anuncio.texto && (t.anuncio.enlace
        ? <Link className="anuncio" to={t.anuncio.enlace}>{t.anuncio.texto}</Link>
        : <p className="anuncio">{t.anuncio.texto}</p>)}
      <Nav />
      <main id="main" key={pathname} className="page-in">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalogo" element={<Catalog />} />
          <Route path="/catalogo/:slug" element={<Product />} />
          <Route path="/servicios" element={<Services />} />
          <Route path="/promociones" element={<Promotions />} />
          <Route path="/contacto" element={<Contact />} />
          <Route path="/pedido" element={<Seguimiento />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <WhatsAppFab />
      {t?.catalogo.carrito !== false && <><BotonCarrito precios={t?.catalogo.precios !== false} /><CartDrawer /><Toast /></>}
    </div>
  );
}

// El sitio público vive bajo "/"; el sistema interno bajo "/admin" (con su propio login y estilos, cargados solo cuando se usan).
export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={null}><AdminApp /></Suspense>} />
      <Route path="*" element={<Public />} />
    </Routes>
  );
}
