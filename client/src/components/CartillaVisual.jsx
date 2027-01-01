import { useRef } from "react";

const FILAS = ["VE", "BIEN", "CADA DÍA", "DE TU VIDA"];
const Filas = ({ className }) => <div className={`cartilla__filas ${className}`}>{FILAS.map((f) => <span key={f}>{f}</span>)}</div>;

// Cartilla del examen: se ve borrosa y el lente, que sigue al mouse o al dedo, la enfoca.
// Mueve dos variables CSS sin volver a renderizar. Es decorativa: el texto de la sección ya dice todo.
export default function CartillaVisual() {
  const caja = useRef(null);
  const cuadro = useRef(0);
  function mover(e) {
    const { clientX, clientY } = e;
    cancelAnimationFrame(cuadro.current);
    cuadro.current = requestAnimationFrame(() => {
      const el = caja.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--x", `${((clientX - r.left) / r.width) * 100}%`);
      el.style.setProperty("--y", `${((clientY - r.top) / r.height) * 100}%`);
    });
  }
  return (
    <div className="cartilla" ref={caja} onPointerMove={mover} onPointerDown={mover} aria-hidden="true">
      <Filas className="cartilla__borrosa" />
      <Filas className="cartilla__nitida" />
      <span className="cartilla__lente" />
      <p>Mueve el lente para enfocar</p>
    </div>
  );
}
