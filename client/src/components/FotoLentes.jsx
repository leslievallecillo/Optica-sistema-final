import { useId } from "react";

const LENTE = "M58 40C150 14 392 14 500 40c30 7 38 34 34 74-14 160-86 320-262 320C108 434 34 296 24 118 21 76 26 49 58 40Z";
const PUENTE = "M534 128C566 92 634 92 666 128";

// La foto de la óptica vista a través de unos lentes: las dos lunas recortan una misma imagen.
// Con `doble`, cada luna muestra una parte distinta (arriba y abajo): sirve para fotos con un lado vacío.
export default function FotoLentes({ src, alt, doble = false }) {
  const id = useId();
  return (
    <svg className="fl" viewBox="0 0 1200 460" role="img" aria-label={alt}>
      <defs>
        <clipPath id={id}><path d={LENTE} /><path d={LENTE} transform="matrix(-1 0 0 1 1200 0)" /></clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="1200" height="460" className="fl__fondo" />
        {doble ? (
          <>
            <svg x="0" width="600" height="460"><image className="fl__img" href={src} x="0" y="-50" width="900" height="756" /></svg>
            <svg x="600" width="600" height="460"><image className="fl__img" href={src} x="50" y="-245" width="900" height="756" /></svg>
          </>
        ) : <image className="fl__img" href={src} y="-60" width="1200" height="580" preserveAspectRatio="xMidYMid slice" />}
      </g>
      <g className="fl__aro">
        <path d={LENTE} /><path d={LENTE} transform="matrix(-1 0 0 1 1200 0)" /><path d={PUENTE} />
      </g>
    </svg>
  );
}
