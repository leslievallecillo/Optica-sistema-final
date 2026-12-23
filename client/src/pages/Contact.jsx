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
      <PageHead titulo="Contacto" foto={FOTOS_OPTICA.fachada.src} alt={FOTOS_OPTICA.fachada.alt} pos={FOTOS_OPTICA.fachada.pos}
        acciones={<>{s?.whatsapp && <a className="btn btn--wa" href={waLink(s.whatsapp, "Hola, quisiera agendar una cita.")} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={18} />Escribir por WhatsApp</a>}{ruta && <a className="btn btn--ghost" href={ruta} target="_blank" rel="noopener noreferrer"><Icon name="route" size={18} />Cómo llegar</a>}</>}>
        Pide una cita o resuelve tus dudas antes de venir. Te respondemos en horario de atención.
      </PageHead>

      <div className="container section">
        <ul className="datos">
          <li className="dato"><span className="dato__ico"><Icon name="pin" size={20} /></span><div><h2>Dirección</h2><p><Fill value={s?.address} empty="por confirmar" /></p></div></li>
          <li className="dato"><span className="dato__ico"><Icon name="clock" size={20} /></span><div><h2>Horario</h2><p><Fill value={s?.hours} empty="por confirmar" /></p></div></li>
          {s?.phone && <li className="dato"><span className="dato__ico"><Icon name="phone" size={20} /></span><div><h2>Teléfono</h2><p><a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>{s.phone}</a></p></div></li>}
          {s?.email && <li className="dato"><span className="dato__ico"><Icon name="chat" size={20} /></span><div><h2>Correo</h2><p><a href={`mailto:${s.email}`}>{s.email}</a></p></div></li>}
        </ul>

        <div className="contacto">
          <div className="contacto__form">
            <InquiryForm />
          </div>
          <div className="contacto__lado">
            <div className="map">{mapa ? <iframe src={mapa} title="Mapa de la óptica" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /> : null}</div>
            <figure className="contacto__foto"><img src={FOTOS_OPTICA.consultorio.src} alt={FOTOS_OPTICA.consultorio.alt} loading="lazy" decoding="async" style={{ objectPosition: FOTOS_OPTICA.consultorio.pos }} /><figcaption>Recepción de la óptica</figcaption></figure>
          </div>
        </div>
      </div>
    </section>
  );
}
