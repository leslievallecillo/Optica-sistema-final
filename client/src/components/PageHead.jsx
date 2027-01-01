// Cabecera de las páginas interiores: un bloque con uno de los colores del banner y, a la derecha,
// una foto vista a través de un lente (`foto`) o cualquier otro contenido (`medio`). Sin ninguno, solo el título.
export default function PageHead({ titulo, children, foto, alt = "", pos, acciones, medio, color = "salvia" }) {
  if (!foto && !medio) {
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
    <header className="phero" style={{ "--fondo": `var(--${color})` }}>
      <div className="phero__txt sobre">
        <h1>{titulo}</h1>
        {children && <p>{children}</p>}
        {acciones && <div className="actions">{acciones}</div>}
      </div>
      {medio ?? <div className="phero__vista"><img src={foto} alt={alt} decoding="async" fetchPriority="high" width="900" height="900" style={pos ? { objectPosition: pos } : undefined} /></div>}
    </header>
  );
}
