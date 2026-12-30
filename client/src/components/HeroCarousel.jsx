import { nube } from "../lib/nube.js";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";

const SLIDES = [
  { id: "rojo", title: "Lentes a tu medida", text: "Examen visual, monturas y lentes en un solo lugar.", tono: "#f2e5e2" },
  { id: "ambar", title: "Calidez tono madera", text: "Formas redondas que suavizan la mirada.", tono: "#f1e8d8" },
  { id: "azul", title: "Carácter en mate", text: "Monturas firmes y cómodas para el día a día.", tono: "#e2e7ee" },
  { id: "negro", title: "El negro de siempre", text: "Líneas limpias que combinan con todo.", tono: "#e8e7e3" },
];

const foto = (id) => nube(`/img/lentes/${id}.webp`);

// Las monturas hacen fila: la siguiente avanza y crece, la actual cae y sale, y el fondo cambia de tono.
export default function HeroCarousel() {
  const n = SLIDES.length;
  const [i, setI] = useState(0);
  const [pausado, setPausado] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [encima, setEncima] = useState(false);
  const [foco, setFoco] = useState(false);
  const toque = useRef(null);
  const ir = (k) => setI(((k % n) + n) % n);

  function onKeyDown(e) {
    const d = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    ir(d);
  }
  function onPointerUp(e) {
    const t = toque.current;
    toque.current = null;
    if (!t) return;
    const dx = e.clientX - t.x;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - t.y)) ir(i - Math.sign(dx));
  }

  return (
    <section className="show" style={{ "--tono": SLIDES[i].tono }} aria-roledescription="carrusel" aria-label="Destacados"
      data-paused={pausado || encima || foco} onKeyDown={onKeyDown}
      onPointerDown={(e) => { if (!e.target.closest("a, button")) toque.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={onPointerUp} onPointerCancel={() => { toque.current = null; }}
      onFocus={(e) => e.target.matches(":focus-visible") && setFoco(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFoco(false); }}>
      <div className="show__stage">
        {SLIDES.map((x, k) => {
          const pos = (k - i + n) % n;
          return (
            <div key={x.id} className="show__lente" data-pos={pos} aria-hidden="true">
              {/* Las monturas en espera también se pueden tocar; con teclado se usan las miniaturas. */}
              <img src={foto(x.id)} alt="" draggable="false" fetchPriority={k === 0 ? "high" : undefined} decoding="async" onClick={pos ? () => ir(k) : undefined} />
            </div>
          );
        })}
      </div>

      <div className="show__texts">
        {SLIDES.map((x, k) => {
          const Tag = k === 0 ? "h1" : "h2";
          return (
            <div key={x.id} className="show__text" data-active={k === i} inert={k !== i} role="group" aria-label={`${k + 1} de ${n}`}>
              <Tag className="show__title">{x.title}</Tag>
              <p>{x.text}</p>
              <Link to="/catalogo" className="arrow">Ver el catálogo <span aria-hidden="true">→</span></Link>
            </div>
          );
        })}
      </div>

      <div className="show__picker" onPointerEnter={(e) => e.pointerType === "mouse" && setEncima(true)} onPointerLeave={() => setEncima(false)}>
        {SLIDES.map((x, k) => (
          <button key={x.id} type="button" className="show__thumb" aria-current={k === i} aria-label={`Ver: ${x.title}`} onClick={() => ir(k)}>
            <img src={foto(x.id)} alt="" draggable="false" />
            <span>{k === i && <i onAnimationEnd={() => ir(i + 1)} />}</span>
          </button>
        ))}
        <button type="button" className="show__pause" aria-label={pausado ? "Reproducir" : "Pausar"} onClick={() => setPausado((p) => !p)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{pausado ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h3v14H7zM14 5h3v14h-3z" />}</svg>
        </button>
      </div>
    </section>
  );
}
