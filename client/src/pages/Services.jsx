import { Link } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import { Loading, ErrorNote } from "../components/State.jsx";
import { Icon } from "../components/Icons.jsx";

export default function Services() {
  useTitle("Servicios");
  const { data, error, loading } = useApi("/services");
  return (
    <section className="page">
      <div className="container">
        <h1 className="page__title">Servicios</h1>
        <p className="lead page__lead">Del examen a la entrega de tus lentes, todo con la misma atención.</p>
        {loading && <Loading />}
        {error && <ErrorNote error={error} />}
        <ul className="svc svc--page">
          {data?.map((s) => (
            <li key={s.slug} className="svc__item">
              <h2>{s.name}</h2>
              <p>{s.details}</p>
              {s.durationMin && <p className="svc__time"><Icon name="clock" size={16} />Duración aproximada: {s.durationMin} minutos</p>}
            </li>
          ))}
        </ul>
        <div className="actions page__action">
          <Link to="/contacto" className="btn">Pedir una cita</Link>
        </div>
      </div>
    </section>
  );
}
