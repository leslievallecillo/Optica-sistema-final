import { Children, useCallback, useEffect, useRef, useState } from "react";

const reducido = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Flecha({ dir }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

// Carrusel sobre scroll-snap: el dedo y el trackpad son nativos; se añaden arrastre con mouse,
// flechas, teclado, indicadores, vuelta al inicio y avance automático que se puede pausar.
export default function Carousel({ label, children, autoplay = 0, single = false, className = "" }) {
  const track = useRef(null);
  const drag = useRef(null);
  const [index, setIndex] = useState(0);
  const [stops, setStops] = useState(1);
  const [encima, setEncima] = useState(false);
  const [foco, setFoco] = useState(false);
  const [pausado, setPausado] = useState(() => reducido());
  const slides = Children.toArray(children);

  const paso = () => {
    const el = track.current;
    const item = el?.firstElementChild;
    if (!item) return 1;
    return item.getBoundingClientRect().width + (parseFloat(getComputedStyle(el).columnGap) || 0);
  };

  const medir = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const s = paso();
    const total = Math.max(1, Math.round((el.scrollWidth - el.clientWidth) / s) + 1);
    setStops(total);
    setIndex(Math.min(total - 1, Math.round(el.scrollLeft / s)));
  }, []);

  useEffect(() => {
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(track.current);
    return () => ro.disconnect();
  }, [medir, slides.length]);

  const ir = useCallback((i) => {
    const el = track.current;
    if (!el) return;
    const destino = ((i % stops) + stops) % stops;
    el.scrollTo({ left: destino * paso(), behavior: reducido() ? "auto" : "smooth" });
  }, [stops]);

  useEffect(() => {
    if (!autoplay || pausado || encima || foco || stops < 2) return undefined;
    const t = setTimeout(() => { if (!document.hidden) ir(index + 1); }, autoplay);
    return () => clearTimeout(t);
  }, [autoplay, pausado, encima, foco, stops, index, ir]);

  function onKeyDown(e) {
    const destino = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: stops - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    ir(destino);
  }

  function onPointerDown(e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, left: track.current.scrollLeft, desde: index, movido: false };
  }
  function onPointerMove(e) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.movido && Math.abs(dx) < 6) return;
    if (!d.movido) { d.movido = true; track.current.setPointerCapture(e.pointerId); track.current.classList.add("is-dragging"); }
    track.current.scrollLeft = d.left - dx;
  }
  function soltar(e) {
    const d = drag.current;
    if (!d?.movido) { drag.current = null; return; }
    const dx = e.clientX - d.x;
    track.current.classList.remove("is-dragging");
    ir(Math.abs(dx) > 48 ? Math.max(0, Math.min(stops - 1, d.desde - Math.sign(dx))) : d.desde);
    setTimeout(() => { drag.current = null; }, 0);
  }

  return (
    <div className={`carousel ${single ? "carousel--single" : ""} ${className}`} role="region" aria-roledescription="carrusel" aria-label={label}
      onMouseEnter={() => setEncima(true)} onMouseLeave={() => setEncima(false)}
      onFocus={() => setFoco(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFoco(false); }}>
      <ul className="carousel__track" ref={track} tabIndex={0} aria-label={`${label}. Usa las flechas izquierda y derecha para moverte.`}
        onScroll={medir} onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={soltar} onPointerCancel={soltar}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => { if (drag.current?.movido) { e.preventDefault(); e.stopPropagation(); } }}>
        {slides.map((s, i) => (
          <li key={s.key} className="carousel__slide" aria-label={`${i + 1} de ${slides.length}`} inert={single && i !== index}>{s}</li>
        ))}
      </ul>
      {stops > 1 && (
        <div className="carousel__bar">
          <div className="carousel__dots">
            {Array.from({ length: stops }, (_, i) => (
              <button key={i} type="button" className="carousel__dot" aria-label={`Ir a la posición ${i + 1}`} aria-current={i === index} onClick={() => ir(i)} />
            ))}
          </div>
          <div className="carousel__ctrls">
            {autoplay > 0 && <button type="button" className="carousel__btn carousel__btn--text" onClick={() => setPausado((p) => !p)}>{pausado ? "Reproducir" : "Pausar"}</button>}
            <button type="button" className="carousel__btn" aria-label="Anterior" onClick={() => ir(index - 1)}><Flecha dir={-1} /></button>
            <button type="button" className="carousel__btn" aria-label="Siguiente" onClick={() => ir(index + 1)}><Flecha dir={1} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
