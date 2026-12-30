import { useCallback, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, prettyModel, todayISO } from "../../lib/format.js";
import { Empty, ErrorBox, EstadoBadge, Field, PageHead, Skeleton, Typeahead } from "../ui.jsx";
import Exportar from "../Exportar.jsx";
import { Buscar, useFiltro } from "../Buscar.jsx";

const hace30 = () => { const d = new Date(`${todayISO()}T00:00:00`); d.setDate(d.getDate() - 30); return d.toLocaleDateString("en-CA"); };
const hora = (iso) => new Date(iso).toLocaleString("es-NI", { dateStyle: "short", timeStyle: "short" });
const TIPO = { inicial: "Inventario inicial", compra: "Compra", venta: "Venta", devolucion: "Devolución", ajuste: "Ajuste" };

// Definición de cada reporte: columnas, cómo se pinta y qué totales muestra.
const DEFS = {
  ventas: { titulo: "Reporte de ventas", sub: "Ventas del período, con saldo pendiente.", fechas: true,
    cols: [["Número", (r) => r.numero], ["Fecha", (r) => fmtDate(r.fecha)], ["Cliente", (r) => r.cliente], ["Vendedor", (r) => r.vendedor ?? ""], ["Total", (r) => money(r.total), "r"], ["Pagado", (r) => money(r.pagado), "r"], ["Saldo", (r) => money(r.saldo), "r"], ["Estado", (r) => <EstadoBadge estado={r.estado} />, "", (r) => r.estado]],
    totales: (t) => [["Ventas", t.cantidad], ["Total vendido", money(t.total)], ["Cobrado", money(t.pagado)], ["Por cobrar", money(t.saldo)]] },
  compras: { titulo: "Reporte de compras", sub: "Compras registradas en el período.", fechas: true,
    cols: [["Número", (r) => r.numero], ["Fecha", (r) => fmtDate(r.fecha)], ["Proveedor", (r) => r.proveedor ?? "Sin proveedor"], ["Unidades", (r) => r.unidades, "r"], ["Total", (r) => money(r.total), "r"], ["Estado", (r) => <EstadoBadge estado={r.estado} />, "", (r) => r.estado]],
    totales: (t) => [["Compras", t.cantidad], ["Unidades", t.unidades], ["Total comprado", money(t.total)]] },
  inventario: { titulo: "Reporte de inventario", sub: "Existencias y valor a costo.", categoria: true,
    cols: [["Código", (r) => r.codigo], ["Producto", (r) => prettyModel(r.modelo)], ["Categoría", (r) => r.categoria], ["Stock", (r) => r.stock, "r"], ["Costo", (r) => money(r.costo), "r"], ["Precio", (r) => (r.precioVenta != null ? money(r.precioVenta) : "Por definir"), "r", (r) => r.precioVenta ?? ""], ["Valor a costo", (r) => money(r.valorCosto), "r"]],
    totales: (t) => [["Productos", t.productos], ["Unidades", t.unidades], ["Valor a costo", money(t.valorCosto)]] },
  utilidades: { titulo: "Reporte de utilidades", sub: "Ingreso menos el costo de los productos vendidos. El costo de fabricación del lente no se registra todavía.", fechas: true,
    cols: [["Número", (r) => r.numero], ["Fecha", (r) => fmtDate(r.fecha)], ["Cliente", (r) => r.cliente], ["Ingreso", (r) => money(r.ingreso), "r"], ["Costo", (r) => money(r.costo), "r"], ["Utilidad", (r) => money(r.utilidad), "r"]],
    totales: (t) => [["Ingreso", money(t.ingreso)], ["Costo", money(t.costo)], ["Utilidad", money(t.utilidad)]] },
  kardex: { titulo: "Kardex", sub: "Movimientos de inventario por producto y fecha.", fechas: true, producto: true,
    cols: [["Fecha", (r) => hora(r.creadoEn)], ["Código", (r) => r.codigo], ["Producto", (r) => prettyModel(r.modelo)], ["Movimiento", (r) => TIPO[r.tipo]], ["Cantidad", (r) => (r.cantidad > 0 ? `+${r.cantidad}` : r.cantidad), "r", (r) => r.cantidad], ["Nota", (r) => r.nota ?? ""], ["Usuario", (r) => r.usuario ?? ""]],
    totales: () => [] },
};

// Columnas de PDF y Excel: [encabezado, valor sin formato, tipo]. Los importes salen como número para poder sumarlos.
const ESTADO_XL = { abierta: "Con saldo", pagada: "Pagada", anulada: "Anulada", activa: "Activa", recibida: "Recibida", registrada: "Registrada" };
const XL = {
  ventas: [["Número", (r) => r.numero], ["Fecha", (r) => r.fecha, "fecha"], ["Cliente", (r) => r.cliente], ["Vendedor", (r) => r.vendedor ?? ""], ["Total", (r) => r.total, "moneda"], ["Pagado", (r) => r.pagado, "moneda"], ["Saldo", (r) => r.saldo, "moneda"], ["Estado", (r) => ESTADO_XL[r.estado] ?? r.estado]],
  compras: [["Número", (r) => r.numero], ["Fecha", (r) => r.fecha, "fecha"], ["Proveedor", (r) => r.proveedor ?? "Sin proveedor"], ["Unidades", (r) => r.unidades, "entero"], ["Total", (r) => r.total, "moneda"], ["Estado", (r) => ESTADO_XL[r.estado] ?? r.estado]],
  inventario: [["Código", (r) => r.codigo], ["Producto", (r) => prettyModel(r.modelo)], ["Categoría", (r) => r.categoria], ["Stock", (r) => r.stock, "entero"], ["Costo", (r) => r.costo, "moneda"], ["Precio de venta", (r) => r.precioVenta ?? "Por definir", "moneda"], ["Valor a costo", (r) => r.valorCosto, "moneda"]],
  utilidades: [["Número", (r) => r.numero], ["Fecha", (r) => r.fecha, "fecha"], ["Cliente", (r) => r.cliente], ["Ingreso", (r) => r.ingreso, "moneda"], ["Costo", (r) => r.costo, "moneda"], ["Utilidad", (r) => r.utilidad, "moneda"]],
  kardex: [["Fecha", (r) => hora(r.creadoEn)], ["Código", (r) => r.codigo], ["Producto", (r) => prettyModel(r.modelo)], ["Movimiento", (r) => TIPO[r.tipo]], ["Cantidad", (r) => r.cantidad, "entero"], ["Nota", (r) => r.nota ?? ""], ["Usuario", (r) => r.usuario ?? ""]],
};
const TOT_XL = { ventas: (t) => [["Ventas", t.cantidad, "entero"], ["Total vendido", t.total, "moneda"], ["Cobrado", t.pagado, "moneda"], ["Por cobrar", t.saldo, "moneda"]],
  compras: (t) => [["Compras", t.cantidad, "entero"], ["Unidades", t.unidades, "entero"], ["Total comprado", t.total, "moneda"]],
  inventario: (t) => [["Productos", t.productos, "entero"], ["Unidades", t.unidades, "entero"], ["Valor a costo", t.valorCosto, "moneda"]],
  utilidades: (t) => [["Ingreso", t.ingreso, "moneda"], ["Costo", t.costo, "moneda"], ["Utilidad", t.utilidad, "moneda"]], kardex: () => [] };

export default function Reportes({ vista: fija }) {
  const { vista: param } = useParams();
  const vista = fija ?? param;
  const def = DEFS[vista];
    useTitle(def?.titulo);
  const [desde, setDesde] = useState(hace30()); const [hasta, setHasta] = useState(todayISO());
  const [estado, setEstado] = useState(""); const [categoria, setCategoria] = useState(""); const [bajo, setBajo] = useState(false); const [prod, setProd] = useState(null);
  const cats = useApi(def?.categoria ? "/admin/inventario/categorias" : null);
  const q = new URLSearchParams();
  if (def?.fechas) { q.set("desde", desde); q.set("hasta", hasta); }
  if (vista === "ventas" && estado) q.set("estado", estado);
  if (def?.categoria && categoria) q.set("categoria", categoria);
  if (def?.categoria && bajo) q.set("bajoStock", "1");
  if (def?.producto && prod) q.set("productoId", prod.id);
  const { data, meta, error, loading, reload } = useApi(def ? `/admin/reportes/${vista}?${q}` : null);
  const buscar = useCallback((t) => api(`/admin/inventario/productos?q=${encodeURIComponent(t)}&limit=8`).then((r) => r.data), []);
  const fil = useFiltro(data, (r) => (XL[vista] ?? []).map(([, g]) => g(r)));
  if (!def) return <Empty title="Reporte no encontrado" />;
  const totales = meta?.totales ? def.totales(meta.totales) : [];
  const filtros = [def.fechas && `Del ${fmtDate(desde)} al ${fmtDate(hasta)}`, vista === "ventas" && estado && `Estado: ${{ abierta: "con saldo", pagada: "pagadas", anulada: "anuladas" }[estado]}`,
    def.categoria && categoria && `Categoría: ${cats.data?.find((c) => c.slug === categoria)?.nombre ?? categoria}`, def.categoria && bajo && "Solo stock bajo", def.producto && prod && `Producto: ${prettyModel(prod.modelo)}`].filter(Boolean);
  return (
    <div className="report">
      <PageHead title={def.titulo} sub={def.sub}>
        <Exportar titulo={def.titulo} filtros={filtros} disabled={!data?.length} datos={fil.visibles}
          totales={meta?.totales ? TOT_XL[vista](meta.totales) : []} columnas={XL[vista]} />
      </PageHead>
      <div className="toolbar no-print">
        <Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} />
        {def.fechas && <><Field label="Desde"><input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} /></Field><Field label="Hasta"><input type="date" value={hasta} min={desde} max={todayISO()} onChange={(e) => setHasta(e.target.value)} /></Field></>}
        {vista === "ventas" && <Field label="Estado"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todas</option><option value="abierta">Con saldo</option><option value="pagada">Pagadas</option><option value="anulada">Anuladas</option></select></Field>}
        {def.categoria && <><Field label="Categoría"><select value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Todas</option>{cats.data?.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select></Field>
          <label className="check"><input type="checkbox" checked={bajo} onChange={(e) => setBajo(e.target.checked)} /> Solo stock bajo</label></>}
        {def.producto && <div className="grow"><Typeahead label="Producto" placeholder="Todos los productos. Escribe para filtrar" fetcher={buscar} minChars={1} render={(p) => <><strong>{prettyModel(p.modelo)}</strong> <small>{p.codigo}</small></>} onSelect={setProd}
          value={prod && <p className="chosen">Filtrando: <strong>{prettyModel(prod.modelo)}</strong> <button type="button" className="linkish" onClick={() => setProd(null)}>Quitar</button></p>} /></div>}
      </div>
      {totales.length > 0 && <dl className="kpis">{totales.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>}
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay datos con esos filtros" /> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr>{def.cols.map(([t, , c]) => <th key={t} className={c}>{t}</th>)}</tr></thead>
          <tbody>{fil.visibles.map((r) => <tr key={r.id}>{def.cols.map(([t, f, c]) => <td key={t} className={`${c ?? ""} ${c === "r" ? "num" : ""}`}>{f(r)}</td>)}</tr>)}</tbody>
        </table></div>))}
    </div>
  );
}
