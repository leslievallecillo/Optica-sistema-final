export function Loading({ label = "Cargando" }) {
  return <p className="state" role="status">{label}…</p>;
}

export function ErrorNote({ error, onRetry }) {
  return (
    <div className="state state--error" role="alert">
      <p>{error?.message ?? "No pudimos cargar esta sección."}</p>
      {onRetry && <button type="button" className="btn btn--ghost" onClick={onRetry}>Reintentar</button>}
    </div>
  );
}
