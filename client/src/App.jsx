import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import Nav from "./components/Nav.jsx";
import Footer from "./components/Footer.jsx";
import WhatsAppFab from "./components/WhatsAppFab.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import Home from "./pages/Home.jsx";
import Catalog from "./pages/Catalog.jsx";
import Product from "./pages/Product.jsx";
import Services from "./pages/Services.jsx";
import Promotions from "./pages/Promotions.jsx";
import Contact from "./pages/Contact.jsx";
import NotFound from "./pages/NotFound.jsx";

const AdminApp = lazy(() => import("./admin/AdminApp.jsx"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [pathname]);
  return null;
}

function Public() {
  const { pathname } = useLocation();
  return (
    <>
      <a className="skip" href="#main">Saltar al contenido</a>
      <ScrollToTop />
      <Nav />
      <main id="main" key={pathname} className="page-in">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalogo" element={<Catalog />} />
          <Route path="/catalogo/:slug" element={<Product />} />
          <Route path="/servicios" element={<Services />} />
          <Route path="/promociones" element={<Promotions />} />
          <Route path="/contacto" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
      <WhatsAppFab />
      <CartDrawer />
    </>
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
