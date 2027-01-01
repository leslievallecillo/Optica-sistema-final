import { Link } from "react-router-dom";
import PageHead from "../components/PageHead.jsx";
import CartillaVisual from "../components/CartillaVisual.jsx";
import { FOTOS_OPTICA } from "../components/Galeria.jsx";
import { useApi, useTitle } from "../lib/hooks.js";
import { useNegocio } from "../lib/store.js";
import { Loading, ErrorNote } from "../components/State.jsx";
import { waLink } from "../components/Icons.jsx";

// Foto de la óptica según el servicio; si no coincide ninguna palabra, se reparten en orden.
function fotoDe(s, i) {
  const t = `${s.slug} ${s.name}`.toLowerCase();
  if (/exam|vista|visual/.test(t)) return FOTOS_OPTICA.caja;
  if (/garant/.test(t)) return FOTOS_OPTICA.monturas;
  if (/repar|ajuste/.test(t)) return FOTOS_OPTICA.tienda;
  return [FOTOS_OPTICA.caja, FOTOS_OPTICA.monturas, FOTOS_OPTICA.tienda][i % 3];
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
      <PageHead titulo="Servicios" color="terracota" medio={<CartillaVisual />}
        acciones={<><Link to="/contacto" className="btn">Agendar examen</Link>{n?.whatsapp && <a className="btn btn--inv" href={waLink(n.whatsapp, "Hola, quisiera información sobre sus servicios.")} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}</>}>
        Del examen visual a la entrega de tus lentes, con la misma atención en cada paso.
      </PageHead>

      <div className="container ini">
        {loading && <Loading />}
        {error && <ErrorNote error={error} />}
        <ul className="srv">
          {data?.map((s, i) => {
            const f = fotoDe(s, i);
            return (
              <li key={s.slug}>
                <img src={f.src} alt={f.alt} loading="lazy" decoding="async" width="600" height="700" style={{ objectPosition: f.pos }} />
                <h2>{s.name}</h2>
                <p>{s.details || s.summary}</p>
                <Link to="/contacto" className="link" aria-label={`Agendar: ${s.name}`}>Agendar</Link>
              </li>
            );
          })}
        </ul>
      </div>

      <section className="pasos-wrap" aria-labelledby="pasos-t">
        <h2 id="pasos-t">Cómo es tu visita</h2>
        <ol className="pasos">
          {PASOS.map(([t, d], i) => <li key={t}><span className="num" aria-hidden="true">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}
        </ol>
      </section>
    </section>
  );
}
