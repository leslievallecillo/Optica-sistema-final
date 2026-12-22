import { useApi, useTitle } from "../lib/hooks.js";
import InquiryForm from "../components/InquiryForm.jsx";
import Fill from "../components/Fill.jsx";

export default function Contact() {
  useTitle("Contacto");
  const { data: store } = useApi("/store");
  return (
    <section className="page">
      <div className="container visit">
        <div className="visit__text">
          <h1 className="page__title">Contacto</h1>
          <p className="lead">Pide una cita o resuelve tus dudas antes de venir.</p>
          <dl className="facts">
            <div><dt>Dirección</dt><dd><Fill value={store?.address} empty="dirección por confirmar" /></dd></div>
            <div><dt>Horario</dt><dd><Fill value={store?.hours} empty="horario por confirmar" /></dd></div>
            {store?.phone && <div><dt>Teléfono</dt><dd>{store.phone}</dd></div>}
            {store?.email && <div><dt>Correo</dt><dd>{store.email}</dd></div>}
          </dl>
        </div>
        <InquiryForm />
      </div>
    </section>
  );
}
