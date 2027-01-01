import PageHead from "../components/PageHead.jsx";
import { FOTOS_OPTICA } from "../components/Galeria.jsx";
import { useApi, useTitle } from "../lib/hooks.js";
import InquiryForm from "../components/InquiryForm.jsx";
import Fill from "../components/Fill.jsx";
import { Icon, waLink } from "../components/Icons.jsx";

export default function Contact() {
  useTitle("Contacto");
  const { data: store } = useApi("/store");
  const s = store;
  const mapa = s?.mapEmbed || (s?.address ? `https://www.google.com/maps?q=${encodeURIComponent(`${s.address}, Nicaragua`)}&output=embed` : "");
  const ruta = s?.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.address}, Nicaragua`)}` : "";
  return (
    <section className="page page--hero">
      <PageHead titulo="Contacto" foto={FOTOS_OPTICA.tienda.src} alt={FOTOS_OPTICA.tienda.alt} pos="50% 100%"
        acciones={<>{s?.whatsapp && <a className="btn" href={waLink(s.whatsapp, "Hola, quisiera agendar una cita.")} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={18} />Escribir por WhatsApp</a>}{ruta && <a className="btn btn--inv" href={ruta} target="_blank" rel="noopener noreferrer"><Icon name="route" size={18} />Cómo llegar</a>}</>}>
        Pide una cita o resuelve tus dudas antes de venir. Te respondemos en horario de atención.
      </PageHead>

      <div className="container ini visita">
        <dl className="datos">
          <div><dt>Dirección</dt><dd><Fill value={s?.address} empty="por confirmar" /></dd></div>
          <div><dt>Horario</dt><dd><Fill value={s?.hours} empty="por confirmar" /></dd></div>
          {s?.phone && <div><dt>Teléfono</dt><dd><a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>{s.phone}</a></dd></div>}
          {s?.email && <div><dt>Correo</dt><dd><a href={`mailto:${s.email}`}>{s.email}</a></dd></div>}
        </dl>
        <div className="visita__form"><InquiryForm /></div>
        {mapa && <div className="map visita__mapa"><iframe src={mapa} title="Mapa de la óptica" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></div>}
      </div>
    </section>
  );
}
