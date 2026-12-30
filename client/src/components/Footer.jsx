import { Link } from "react-router-dom";
import { useNegocio } from "../lib/store.js";
import Logo from "./Logo.jsx";
import Fill from "./Fill.jsx";
import Redes from "./Redes.jsx";

export default function Footer() {
  const n = useNegocio();
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <p className="footer__mark"><Logo size={56} />{n?.business_name || "Óptica 2020"}</p>
          {n?.tagline && <p className="footer__tag">{n.tagline}</p>}
          <Redes n={n} />
        </div>
        <div>
          <h2 className="footer__h">Navegar</h2>
          <ul className="footer__links">
            <li><Link to="/catalogo">Catálogo</Link></li>
            <li><Link to="/servicios">Servicios</Link></li>
            <li><Link to="/promociones">Promociones</Link></li>
            <li><Link to="/contacto">Contacto</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="footer__h">Visítanos</h2>
          <ul className="footer__links">
            <li><Fill value={n?.address} empty="Dirección por confirmar" /></li>
            <li><Fill value={n?.hours} empty="Horario por confirmar" /></li>
            {n?.phone && <li>{n.phone}</li>}
            {n?.email && <li>{n.email}</li>}
            {n?.ruc && <li>RUC: {n.ruc}</li>}
          </ul>
        </div>
      </div>
      <div className="container footer__bottom">
        {n?.tienda?.pie.nota && <p className="footer__legal">{n.tienda.pie.nota}</p>}
        <p className="footer__legal">© 2026 {n?.business_name || "Óptica 2020"}. Todos los derechos reservados.</p>
      </div>
    </footer>
  );
}
