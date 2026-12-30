import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./foto.css";

// Imagen de producto que se amplía al tocarla.
export default function Foto({ src, alt = "", className = "", ...img }) {
  const [abierta, setAbierta] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (abierta && !ref.current?.open) ref.current?.showModal(); }, [abierta]);
  return (
    <>
      <button type="button" className="foto" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAbierta(true); }} aria-label={`Ampliar ${alt || "imagen"}`}>
        <img src={src} alt={alt} className={className} {...img} />
      </button>
      {abierta && createPortal(
        <dialog ref={ref} className="visor" onClose={() => setAbierta(false)} onClick={() => setAbierta(false)} aria-label={alt || "Imagen ampliada"}>
          <img src={src} alt={alt} />
          {alt && <p>{alt}</p>}
          <button type="button" className="visor__x" autoFocus>Cerrar ✕</button>
        </dialog>, document.body)}
    </>
  );
}
