// Siluetas de tarjeta mientras llega el catálogo.
export default function GridSkeleton({ n = 8 }) {
  return (
    <div role="status">
      <span className="visually-hidden">Cargando el catálogo</span>
      <ul className="grid" aria-hidden="true">
        {Array.from({ length: n }, (_, i) => (
          <li key={i} className="skel"><div className="skel__media" /><div className="skel__line" /><div className="skel__line skel__line--short" /></li>
        ))}
      </ul>
    </div>
  );
}
