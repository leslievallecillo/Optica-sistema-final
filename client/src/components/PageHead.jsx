// Cabecera de las páginas interiores: título grande, una línea que explica qué hay y, si se da, una foto de la óptica.
export default function PageHead({ titulo, children, foto, alt = "", pos, acciones }) {
  if (!foto) {
    return (
      <header className="phead">
        <div className="container phead__in">
          <h1>{titulo}</h1>
          {children && <p>{children}</p>}
        </div>
      </header>
    );
  }
  return (
    <header className="phero">
      <div className="phero__in">
        <div className="phero__text">
          <h1>{titulo}</h1>
          {children && <p>{children}</p>}
          {acciones && <div className="actions">{acciones}</div>}
        </div>
        <figure className="phero__foto"><img src={foto} alt={alt} decoding="async" fetchPriority="high" style={pos ? { objectPosition: pos } : undefined} /></figure>
      </div>
    </header>
  );
}
