// Fotos reales de Óptica 20/20 (tomadas de sus videos de TikTok).
// pos = qué parte de la foto se prioriza al recortar (para que no se corten los rostros ni el letrero).
export const FOTOS_OPTICA = {
  consultorio: { src: "/img/optica/consultorio.webp", alt: "Recepción de Óptica 20/20: el asesor, la optometrista y una paciente frente al logo", txt: "Recepción y atención", pos: "50% 30%" },
  fachada: { src: "/img/optica/fachada.webp", alt: "Entrada de Óptica 20/20 en Bo. Monseñor Lezcano, Managua, con su letrero", txt: "Nuestra entrada en Managua", pos: "50% 45%" },
  monturas: { src: "/img/optica/monturas.webp", alt: "Pared de monturas en exhibición", txt: "Monturas en exhibición", pos: "30% 50%" },
  caja: { src: "/img/optica/caja-de-pruebas.webp", alt: "Caja de lentes de prueba y montura de prueba para el examen visual", txt: "Equipo para el examen visual", pos: "50% 50%" },
  ojo: { src: "/img/optica/optometrista-ojo.webp", alt: "Optometrista explicando con un modelo del ojo", txt: "Te explicamos tu diagnóstico", pos: "50% 15%" },
  optometrista: { src: "/img/optica/optometrista.webp", alt: "Optometrista de Óptica 20/20 frente a la cartilla de visión", txt: "Examen con optometrista", pos: "50% 20%" },
};
FOTOS_OPTICA.tienda = FOTOS_OPTICA.fachada;

export default function Galeria({ titulo = "Así es la óptica", texto }) {
  const orden = ["consultorio", "fachada", "monturas", "caja", "ojo"];
  return (
    <section className="section" aria-labelledby="gal-t">
      <div className="container">
        <div className="split-head"><h2 id="gal-t">{titulo}</h2>{texto && <p className="gal__nota">{texto}</p>}</div>
        <ul className="gal">
          {orden.map((k) => (
            <li key={k} className={`gal__item gal__item--${k}`}>
              <img src={FOTOS_OPTICA[k].src} alt={FOTOS_OPTICA[k].alt} loading="lazy" decoding="async" style={{ objectPosition: FOTOS_OPTICA[k].pos }} />
              <span className="gal__txt">{FOTOS_OPTICA[k].txt}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
