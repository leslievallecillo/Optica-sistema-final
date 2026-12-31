import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApi, useTitle } from "../lib/hooks.js";
import PageHead from "../components/PageHead.jsx";
import ProductCard from "../components/ProductCard.jsx";
import GridSkeleton from "../components/Skeleton.jsx";
import { ErrorNote } from "../components/State.jsx";
import { GENDERS } from "../lib/format.js";
import { useNegocio } from "../lib/store.js";
import Promo from "../components/Promo.jsx";
import { PromoCard } from "../components/WebCatalog.jsx";

const SORTS = [
  ["relevancia", "Disponibles primero"],
  ["precio-asc", "Precio, de menor a mayor"],
  ["precio-desc", "Precio, de mayor a menor"],
  ["nombre", "Nombre"],
];

export default function Catalog() {
  useTitle("Catálogo");
  const negocio = useNegocio();
  const tienda = negocio?.tienda;
  const publicados = useApi("/web-catalog").data?.filter((i) => i.section === "otros") ?? [];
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

  const etiquetas = [
    ["q", filters.q && `“${filters.q}”`],
    ["shape", filters.shape && `Forma ${filters.shape}`],
    ["gender", GENDERS[filters.gender]],
    ["material", filters.material],
    ["max", filters.max && `Hasta C$ ${filters.max}`],
  ].filter(([, t]) => t);

  const [panel, setPanel] = useState(false);
  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setPanel(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);
  const nFiltros = nActivos + (filters.q ? 1 : 0);

  return (
    <section className="page page--head catalog-page">
      <PageHead titulo={tienda?.catalogo.titulo || "Catálogo"}>{tienda?.catalogo.texto || "Monturas y lentes para elegir con calma. Pregunta por cualquiera en la óptica o por WhatsApp."}</PageHead>
      <div className="container">
        <Promo />
        <nav className="cats" aria-label="Categorías">
          <button type="button" aria-pressed={!filters.category} onClick={() => update({ category: "" })}>Todo</button>
          {categories.data?.map((c) => (
            <button key={c.slug} type="button" aria-pressed={filters.category === c.slug} onClick={() => update({ category: c.slug })}>{c.name} <span className="num">{c.count}</span></button>
          ))}
        </nav>

        <div className="catalog">
          <div className="catalog__side">
            <button type="button" className="btn btn--ghost catalog__toggle" aria-expanded={panel} aria-controls="filtros" onClick={() => setPanel((v) => !v)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" /></svg>
              Filtros{nFiltros > 0 ? ` (${nFiltros})` : ""}
            </button>
            {panel && <button type="button" className="sheet-veil" aria-label="Cerrar filtros" onClick={() => setPanel(false)} />}
            <form id="filtros" className="filterpanel" data-open={panel} role="search" aria-label="Filtrar el catálogo" onSubmit={(e) => e.preventDefault()}>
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
              <button type="button" className="btn filterpanel__done" onClick={() => setPanel(false)}>Ver {products.meta?.total ?? ""} productos</button>
              {active && <button type="button" className="link filterpanel__clear" onClick={() => setParams({}, { replace: true })}>Quitar filtros</button>}
            </form>
          </div>

          <div className="catalog__main">
            <div className="toolbar">
              <p className="results num" role="status" aria-live="polite">{products.meta ? `${products.meta.total} ${products.meta.total === 1 ? "producto" : "productos"}` : "\u00a0"}</p>
              <div className="toolbar__sort">
                <label htmlFor="sort">Ordenar</label>
                <select id="sort" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </div>
            </div>

            {etiquetas.length > 0 && (
              <ul className="applied" aria-label="Filtros aplicados">
                {etiquetas.map(([k, t]) => <li key={k}><button type="button" onClick={() => { if (k === "q") setQ(""); update({ [k]: "" }); }}>{t} <span aria-hidden="true">×</span><span className="visually-hidden">, quitar</span></button></li>)}
              </ul>
            )}
            <h2 className="visually-hidden">Productos</h2>
            {products.loading && !products.data && <GridSkeleton />}
            {products.error && <ErrorNote error={products.error} />}
            {products.data && products.data.length === 0 && (
              <div className="state"><p>Ningún producto coincide con esa búsqueda.</p><button type="button" className="btn btn--ghost" onClick={limpiar}>Ver todo el catálogo</button></div>
            )}
            {products.data?.length > 0 && <ul className="grid grid--entra" key={products.data.map((p) => p.slug).join()} aria-busy={products.loading}>{products.data.map((p, i) => <li key={p.slug} style={{ "--n": i % 8 }}><ProductCard product={p} priority={i < 2} /></li>)}</ul>}
            {products.meta?.pages > 1 && (
              <nav className="pager" aria-label="Páginas del catálogo">
                <button type="button" className="btn btn--ghost" disabled={products.meta.page <= 1} onClick={() => update({ page: String(products.meta.page - 1) })}>Anterior</button>
                <p className="num">Página {products.meta.page} de {products.meta.pages}</p>
                <button type="button" className="btn btn--ghost" disabled={products.meta.page >= products.meta.pages} onClick={() => update({ page: String(products.meta.page + 1) })}>Siguiente</button>
              </nav>
            )}
            {!active && publicados.length > 0 && (
              <section className="publicados" aria-labelledby="pub-t">
                <h2 id="pub-t">También en la óptica</h2>
                <ul className="promos promos--page">{publicados.map((p) => <PromoCard key={p.id} item={p} whatsapp={negocio?.whatsapp} />)}</ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
