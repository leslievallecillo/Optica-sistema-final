// Un dato que el negocio aún no ha entregado: se muestra como hueco, nunca inventado.
export default function Fill({ value, empty }) {
  return value ? <>{value}</> : <span className="fill">{empty}</span>;
}
