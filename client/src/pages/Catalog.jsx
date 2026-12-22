import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import ProductCard from "../components/ProductCard.jsx";
import { Loading, ErrorNote } from "../components/State.jsx";
import { GENDERS } from "../lib/format.js";

const SORTS = [
  ["relevancia", "Disponibles primero"],
  ["precio-asc", "Precio, de menor a mayor"],
  ["precio-desc", "Precio, de mayor a menor"],
  ["nombre", "Nombre"],
];

export default function Catalog() {
  useTitle("Catálogo");
  const [params, setParams] = useSearchParams();
  const categories = useApi("/catalog/categories");
  const facets = useApi("/catalog/facets");

  const filters = useMemo(() => ({
    category: params.get("category") ?? "",
    shape: params.get("shape") ?? "",
    material: params.get("material") ?? "",
    gender: params.get("gender") ?? "",
    q: params.get("q") ?? "",
    max: params.get("max") ?? "",
    sort: params.get("sort") ?? "relevancia",
    page: params.get("page") ?? "1",
  }), [params]);

  // El buscador escribe en la URL con un pequeño retraso.
  const [q, setQ] = useState(filters.q);
  useEffect(() => setQ(filters.q), [filters.q]);
  useEffect(() => {
    if (q === filters.q) return undefined;
    const t = setTimeout(() => update({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  function update(patch) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries({ page: "", ...patch })) {
      if (v && v !== "relevancia") next.set(k, v); else next.delete(k);
    }
    setParams(next, { replace: true });
  }

  const apiQuery = new URLSearchParams({ limit: "20" });
  for (const [k, v] of Object.entries(filters)) if (v) apiQuery.set(k, v);
  const products = useApi(`/catalog/products?${apiQuery}`);
  const active = filters.category || filters.shape || filters.material || filters.gender || filters.q || filters.max;
  const showShape = (facets.data?.shapes.length ?? 0) > 0;

  const nActivos = [filters.shape, filters.material, filters.gender, filters.max].filter(Boolean).length;
  const limpiar = () => setParams(filters.sort !== "relevancia" ? { sort: filters.sort } : {}, { replace: true });

  const [panel, setPanel] = useState(false);
  const nFiltros = nActivos + (filters.q ? 1 : 0);

  return (
    <section className="page catalog-page">
      <div className="container">
        <h1 className="visually-hidden">Catálogo</h1>
        <nav className="chips" aria-label="Categorías">
          <button type="button" aria-pressed={!filters.category} onClick={() => update({ category: "" })}>Todo</button>
          {categories.data?.map((c) => (
            <button key={c.slug} type="button" aria-pressed={filters.category === c.slug} onClick={() => update({ category: c.slug })}>{c.name}<span className="num">{c.count}</span></button>
          ))}
        </nav>

        <div className="toolbar">
          <button type="button" className="toolbar__filters" aria-expanded={panel} aria-controls="filtros" onClick={() => setPanel((v) => !v)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" /></svg>
            Filtros{nFiltros > 0 ? ` (${nFiltros})` : ""}
          </button>
          <div className="toolbar__sort">
            <label htmlFor="sort">Ordenar por:</label>
            <select id="sort" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <p className="results num" role="status" aria-live="polite">{products.meta ? `${products.meta.total} ${products.meta.total === 1 ? "producto" : "productos"}` : "\u00a0"}</p>
          </div>
        </div>

        {panel && (
          <form id="filtros" className="filterpanel" role="search" onSubmit={(e) => e.preventDefault()}>
            <div className="filters__field">
              <label htmlFor="q">Buscar</label>
              <input id="q" type="search" value={q} maxLength={80} placeholder="Nombre o color" onChange={(e) => setQ(e.target.value)} />
            </div>
            {showShape && (
              <>
                <div className="filters__field"><label htmlFor="shape">Forma</label>
                  <select id="shape" value={filters.shape} onChange={(e) => update({ shape: e.target.value })}><option value="">Todas</option>{facets.data?.shapes.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></div>
                <div className="filters__field"><label htmlFor="gender">Para</label>
                  <select id="gender" value={filters.gender} onChange={(e) => update({ gender: e.target.value })}><option value="">Todos</option>{Object.entries(GENDERS).filter(([k]) => k !== "unisex").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              </>
            )}
            <div className="filters__field"><label htmlFor="material">Material</label>
              <select id="material" value={filters.material} onChange={(e) => update({ material: e.target.value })}><option value="">Todos</option>{facets.data?.materials.map((m) => <option key={m}>{m}</option>)}</select></div>
            <div className="filters__field"><label htmlFor="max">Precio máximo</label>
              <select id="max" value={filters.max} onChange={(e) => update({ max: e.target.value })}><option value="">Sin límite</option>{[300, 600, 1000, 1500, 2500].map((n) => <option key={n} value={n}>Hasta C$ {n}</option>)}</select></div>
            {active && <button type="button" className="link filterpanel__clear" onClick={() => setParams({}, { replace: true })}>Quitar filtros</button>}
          </form>
        )}

        {products.loading && !products.data && <Loading label="Cargando el catálogo" />}
        {products.error && <ErrorNote error={products.error} />}
        {products.data && products.data.length === 0 && (
          <div className="state"><p>Ningún producto coincide con esa búsqueda.</p><button type="button" className="btn btn--ghost" onClick={limpiar}>Ver todo el catálogo</button></div>
        )}
        {products.data?.length > 0 && <ul className="grid" aria-busy={products.loading}>{products.data.map((p) => <li key={p.slug}><ProductCard product={p} /></li>)}</ul>}
        {products.meta?.pages > 1 && (
          <nav className="pager" aria-label="Páginas del catálogo">
            <button type="button" className="btn btn--ghost" disabled={products.meta.page <= 1} onClick={() => update({ page: String(products.meta.page - 1) })}>Anterior</button>
            <p className="num">Página {products.meta.page} de {products.meta.pages}</p>
            <button type="button" className="btn btn--ghost" disabled={products.meta.page >= products.meta.pages} onClick={() => update({ page: String(products.meta.page + 1) })}>Siguiente</button>
          </nav>
        )}
      </div>
    </section>
  );
}
