import { Link } from "react-router-dom";
import PageHead from "../components/PageHead.jsx";
import Galeria, { FOTOS_OPTICA } from "../components/Galeria.jsx";
import { useApi, useTitle } from "../lib/hooks.js";
import { useNegocio } from "../lib/store.js";
import { Loading, ErrorNote } from "../components/State.jsx";
import { waLink } from "../components/Icons.jsx";

// Foto de la óptica según el servicio; si no coincide ninguna palabra, se reparten en orden.
function fotoDe(s, i) {
  const t = `${s.slug} ${s.name}`.toLowerCase();
  if (/exam|vista|visual/.test(t)) return FOTOS_OPTICA.ojo;
  if (/garant/.test(t)) return FOTOS_OPTICA.monturas;
  if (/repar|ajuste/.test(t)) return FOTOS_OPTICA.caja;
  return [FOTOS_OPTICA.ojo, FOTOS_OPTICA.monturas, FOTOS_OPTICA.caja][i % 3];
}

const PASOS = [
  ["Agenda", "Escríbenos por WhatsApp o desde el formulario y elige el día."],
  ["Examen visual", "El optometrista revisa tu vista y te explica el resultado."],
  ["Elige tu montura", "Te ayudamos a escoger la que va con tu rostro y tu receta."],
  ["Retira tus lentes", "Te avisamos cuando estén listos y te los ajustamos."],
];

export default function Services() {
  useTitle("Servicios");
  const n = useNegocio();
  const { data, error, loading } = useApi("/services");
  return (
    <section className="page page--hero">
      <PageHead titulo="Servicios" foto={FOTOS_OPTICA.consultorio.src} alt={FOTOS_OPTICA.consultorio.alt} pos={FOTOS_OPTICA.consultorio.pos}
        acciones={<><Link to="/contacto" className="btn">Agendar examen</Link>{n?.whatsapp && <a className="btn btn--ghost" href={waLink(n.whatsapp, "Hola, quisiera información sobre sus servicios.")} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}</>}>
        Del examen visual a la entrega de tus lentes, con la misma atención en cada paso.
      </PageHead>

      <div className="container section">
        {loading && <Loading />}
        {error && <ErrorNote error={error} />}
        <ul className="srv">
          {data?.map((s, i) => {
            const f = fotoDe(s, i);
            return (
              <li key={s.slug} className="srv__card">
                <div className="srv__foto"><img src={f.src} alt={f.alt} loading="lazy" decoding="async" style={{ objectPosition: f.pos }} /></div>
                <div className="srv__body">
                  <h2>{s.name}</h2>
                  <p>{s.details}</p>
                  <div className="srv__pie">
                    <Link to="/contacto" className="srv__ir" aria-label={`Agendar: ${s.name}`}>Agendar <span aria-hidden="true">→</span></Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <section className="pasos-wrap" aria-labelledby="pasos-t">
        <div className="container">
          <h2 id="pasos-t">Cómo es tu visita</h2>
          <ol className="pasos">
            {PASOS.map(([t, d], i) => (
              <li key={t} className="paso"><span className="paso__n num" aria-hidden="true">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <Galeria texto="Fotos de nuestro local en Managua." />
    </section>
  );
}
