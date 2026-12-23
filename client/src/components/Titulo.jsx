// Titular cuyas palabras suben una tras otra desde una máscara.
export default function Titulo({ as: Tag = "h2", texto, className = "" }) {
  return (
    <Tag className={`titulo ${className}`} aria-label={texto}>
      {texto.split(" ").map((p, i) => (
        <span key={i} className="titulo__caja" aria-hidden="true"><span className="titulo__palabra" style={{ "--n": i }}>{p}</span>{" "}</span>
      ))}
    </Tag>
  );
}
