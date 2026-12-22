import { useState } from "react";
import { Link } from "react-router-dom";
import { useApi, useTitle } from "../../lib/hooks.js";
import { money, prettyModel } from "../../lib/format.js";
import { ErrorBox, Field, PageHead, Skeleton } from "../ui.jsx";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesCorto = (m) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

function Barras({ serie }) {
  const W = 720, H = 260, L = 56, B = 28, T = 12;
  const max = Math.max(1, ...serie.flatMap((s) => [s.ventas, s.compras]));
  const paso = (Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1)) / 2 || 1;
  const techo = Math.ceil(max / paso) * paso;
  const y = (v) => T + (H - T - B) * (1 - v / techo);
  const ancho = (W - L) / serie.length;
  const ticks = Array.from({ length: Math.round(techo / paso) + 1 }, (_, i) => i * paso);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Ventas y compras por mes" className="chart">
      {ticks.map((t) => (
        <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} className="chart__grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="chart__tick">{t >= 1000 ? `${t / 1000}k` : t}</text></g>))}
      {serie.map((s, i) => {
        const x = L + i * ancho + ancho * 0.15, w = (ancho * 0.7) / 2;
        return (
          <g key={s.mes}>
            <rect x={x} y={y(s.ventas)} width={w} height={H - B - y(s.ventas)} className="chart__v"><title>{`${mesCorto(s.mes)}: ventas ${money(s.ventas)}`}</title></rect>
            <rect x={x + w + 2} y={y(s.compras)} width={w} height={H - B - y(s.compras)} className="chart__c"><title>{`${mesCorto(s.mes)}: compras ${money(s.compras)}`}</title></rect>
            <text x={L + i * ancho + ancho / 2} y={H - 8} textAnchor="middle" className="chart__tick">{mesCorto(s.mes)}</text>
          </g>);
      })}
    </svg>
  );
}

export default function Dashboard({ embebido = false }) {
  useTitle(embebido ? "Inicio" : "Estadísticas");
  const [meses, setMeses] = useState("12");
  const { data: d, error, loading, reload } = useApi(`/admin/dashboard?meses=${meses}`);
  const tot = d?.serie.reduce((a, s) => ({ v: a.v + s.ventas, c: a.c + s.compras }), { v: 0, c: 0 });
  return (
    <>
      {embebido ? (
        <div className="subhead"><h2>Resumen del negocio</h2>
          <Field label="Período"><select value={meses} onChange={(e) => setMeses(e.target.value)}><option value="6">6 meses</option><option value="12">12 meses</option><option value="24">24 meses</option></select></Field></div>
      ) : (
        <PageHead title="Estadísticas" sub="Ventas y compras del negocio.">
          <Field label="Período"><select value={meses} onChange={(e) => setMeses(e.target.value)}><option value="6">6 meses</option><option value="12">12 meses</option><option value="24">24 meses</option></select></Field>
        </PageHead>
      )}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !d && <Skeleton />}
      {d && <>
        <dl className="kpis">
          <div><dt>Ventas del mes</dt><dd className="num">{money(d.ventasMes)}</dd></div>
          <div><dt>Compras del mes</dt><dd className="num">{money(d.comprasMes)}</dd></div>
          <div><dt>Por cobrar</dt><dd className="num">{money(d.porCobrar)}</dd></div>
          <div><dt>Valor del inventario</dt><dd className="num">{money(d.valorInventario)}</dd></div>
          <div><dt>Lentes en proceso</dt><dd className="num">{d.lentesEnProceso}</dd></div>
          <div className={d.bajoStock > 0 ? "is-warn" : ""}><dt>Stock bajo</dt><dd className="num">{d.bajoStock}{d.bajoStock > 0 && <Link to="/admin/inventario" className="kpis__go">Revisar</Link>}</dd></div>
        </dl>
        <section className="panel"><h2>Ventas y compras por mes</h2>
          <ul className="legend"><li><span className="sw sw--v" /> Ventas {money(tot.v)}</li><li><span className="sw sw--c" /> Compras {money(tot.c)}</li></ul>
          <Barras serie={d.serie} />
          <table className="visually-hidden"><caption>Datos del gráfico</caption><thead><tr><th>Mes</th><th>Ventas</th><th>Compras</th></tr></thead>
            <tbody>{d.serie.map((s) => <tr key={s.mes}><td>{s.mes}</td><td>{s.ventas}</td><td>{s.compras}</td></tr>)}</tbody></table>
        </section>
        <div className="cols-2">
          <section className="panel"><h2>Más vendidos (90 días)</h2>
            {d.topProductos.length === 0 ? <p className="muted">Aún no hay ventas de productos.</p> : (
              <table className="table"><thead><tr><th>Producto</th><th className="r">Unidades</th><th className="r">Monto</th></tr></thead>
                <tbody>{d.topProductos.map((p) => <tr key={p.modelo}><td>{prettyModel(p.modelo)}</td><td className="r num">{p.unidades}</td><td className="r num">{money(p.monto)}</td></tr>)}</tbody></table>)}
          </section>
          <section className="panel"><h2>Ingresos por tipo (90 días)</h2>
            {d.porTipo.length === 0 ? <p className="muted">Sin datos todavía.</p> : (
              <table className="table"><thead><tr><th>Tipo</th><th className="r">Monto</th></tr></thead>
                <tbody>{d.porTipo.map((t) => <tr key={t.tipo}><td>{t.tipo === "lente" ? "Lentes" : "Productos"}</td><td className="r num">{money(t.monto)}</td></tr>)}</tbody></table>)}
          </section>
        </div>
      </>}
    </>
  );
}
