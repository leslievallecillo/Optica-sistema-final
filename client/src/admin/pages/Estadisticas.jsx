import { useState } from "react";
import { Link } from "react-router-dom";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, prettyModel, todayISO } from "../../lib/format.js";
import { Delta, Empty, ErrorBox, Field, PageHead, Skeleton } from "../ui.jsx";
import Exportar from "../Exportar.jsx";
import { Anillo, Area, Kpi } from "../Graficas.jsx";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const mes = (m) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

function periodo(k) {
  const h = todayISO(); const d = new Date(`${h}T12:00:00Z`);
  if (k === "mes") return [`${h.slice(0, 7)}-01`, h];
  if (k === "anio") return [`${h.slice(0, 4)}-01-01`, h];
  if (k === "12m") { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 11); return [d.toISOString().slice(0, 10), h]; }
  d.setUTCDate(d.getUTCDate() - Number(k) + 1);
  return [d.toISOString().slice(0, 10), h];
}

// Todos los meses del período, también los que no tuvieron ventas.
function todosLosMeses(meses, desde, hasta) {
  const out = [];
  for (let m = desde.slice(0, 7); m <= hasta.slice(0, 7) && out.length < 60;) {
    out.push(meses.find((x) => x.etiqueta === m) ?? { etiqueta: m, monto: 0, n: 0 });
    const [a, b] = m.split("-").map(Number); m = b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, "0")}`;
  }
  return out;
}

// Barras horizontales: nombre y cifra arriba, debajo la barra proporcional al mayor de la lista.
function Barras({ titulo, sub, filas, nombre = (x) => x, unidad }) {
  const max = Math.max(1, ...filas.map((f) => f.monto));
  const total = filas.reduce((s, f) => s + f.monto, 0);
  return (
    <section className="tb"><header className="tb__head"><div><h2>{titulo}</h2><p>{sub}</p></div></header>
      {total === 0 ? <p className="tb__vacio">Sin datos en estas fechas.</p> : (
        <ul className="barras">{filas.map((f) => (
          <li key={f.etiqueta}>
            <span>{nombre(f.etiqueta)} <small>{f.n} {f.n === 1 ? unidad.replace(/s$/, "") : unidad}</small></span>
            <b>{money(f.monto)}</b>
            <i aria-hidden="true"><i style={{ width: `${(f.monto / max) * 100}%` }} /></i>
          </li>))}</ul>)}
    </section>
  );
}

// Columnas por día: ocupan el alto de la tarjeta de al lado y destacan el mejor día.
function Semana({ filas }) {
  const max = Math.max(1, ...filas.map((f) => f.monto));
  return (
    <section className="tb"><header className="tb__head"><div><h2>Ventas por día de la semana</h2><p>Qué días se vende más</p></div></header>
      <ol className="dias">{filas.map((f) => (
        <li key={f.etiqueta} className={f.monto === max ? "es-mejor" : ""} title={`${f.etiqueta}: ${money(f.monto)} en ${f.n} ventas`}>
          <b aria-hidden="true">{f.monto >= 1000 ? `${Math.round(f.monto / 100) / 10}k` : Math.round(f.monto)}</b>
          <span><i style={{ height: `${(f.monto / max) * 100}%` }} /></span>
          <small aria-hidden="true">{f.etiqueta.slice(0, 3)}</small><span className="visually-hidden">{f.etiqueta}: {money(f.monto)}</span>
        </li>))}</ol>
    </section>
  );
}

function Cuenta({ titulo, sub, filas, pie, clase = "" }) {
  return (
    <section className={`tb ${clase}`}><header className="tb__head"><div><h2>{titulo}</h2><p>{sub}</p></div></header>
      <dl className="cuenta">{filas.map(([t, v, tono]) => <div key={t} className={tono}><dt>{t}</dt><dd>{v}</dd></div>)}</dl>
      {pie && <p className="tb__nota">{pie}</p>}
    </section>
  );
}

export default function Estadisticas() {
  useTitle("Estadísticas");
  const [k, setK] = useState("anio");
  const [[desde, hasta], setRango] = useState(() => periodo("anio"));
  const valido = desde && hasta && desde <= hasta;
  const { data: d, error, loading, reload } = useApi(valido ? `/admin/contabilidad/estadisticas?desde=${desde}&hasta=${hasta}` : null);
  const elegir = (v) => { setK(v); setRango(periodo(v)); };
  const pendiente = d ? d.saldoMes.reduce((s, m) => s + m.monto, 0) : 0;   // lo que falta cobrar de las ventas del período
  const filas = d ? [["Ventas por mes", d.meses, mes], ["Productos", d.productos, prettyModel], ["Cómo pagan", d.formas]]
    .flatMap(([s, lista, n = (x) => x]) => lista.map((x) => ({ s, c: n(x.etiqueta), n: x.n, m: x.monto }))) : [];
  return (
    <>
      <PageHead title="Estadísticas" sub="Resultados del período que elijas."><Exportar titulo="Estadísticas" disabled={!d} datos={filas}
        filtros={valido ? [`Del ${fmtDate(desde)} al ${fmtDate(hasta)}`] : []}
        totales={d ? [["Vendido", d.vendido, "moneda"], ["Cobrado", d.cobrado, "moneda"], ["Por cobrar", d.saldo.monto, "moneda"], ["Utilidad", d.utilidad, "moneda"]] : []}
        columnas={[["Sección", (r) => r.s], ["Concepto", (r) => r.c], ["Cantidad", (r) => r.n, "entero"], ["Monto", (r) => r.m, "moneda"]]} /></PageHead>
      <div className="inf__filtros">
        <div className="chips" role="group" aria-label="Período">
          {[["mes", "Este mes"], ["30", "30 días"], ["90", "90 días"], ["anio", "Este año"], ["12m", "12 meses"]].map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={k === v} onClick={() => elegir(v)}>{l}</button>)}
        </div>
        <div className="inf__fechas">
        <Field label="Desde"><input type="date" value={desde} max={hasta} onChange={(e) => { setK(""); setRango([e.target.value, hasta]); }} /></Field>
        <Field label="Hasta"><input type="date" value={hasta} min={desde} max={todayISO()} onChange={(e) => { setK(""); setRango([desde, e.target.value]); }} /></Field>
        </div>
      </div>
      {!valido && <p className="field__error" role="alert">Revisa las fechas.</p>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !d && <Skeleton />}
      {d && <>
        <div className="dk">
          <Kpi id="e-vend" titulo="Vendido" icono="cart" valor={money(d.vendido)} serie={d.meses.map((m) => m.monto)} delta={{ actual: d.vendido, previo: d.previo.vendido }} />
          <Kpi id="e-cobr" titulo="Cobrado" icono="cash" valor={money(d.cobrado)} serie={d.cobrosMes.map((m) => m.monto)} delta={{ actual: d.cobrado, previo: d.previo.cobrado }} />
          <Kpi id="e-prom" titulo="Venta promedio" icono="bag" valor={money(d.ticket)} serie={d.meses.map((m) => m.monto / m.n)} delta={{ actual: d.ticket, previo: d.previo.ticket }} />
          <Kpi id="e-saldo" titulo="Por cobrar" icono="doc" valor={money(d.saldo.monto)} serie={d.saldoMes.map((m) => m.monto)} nota={`${d.saldo.n} ventas con saldo`} />
        </div>
        {d.ventas === 0 && <Empty title="No hay ventas en estas fechas" />}
        <div className="dk-fila">
          <Area titulo="Ventas por mes" sub={`Del ${fmtDate(d.desde)} al ${fmtDate(d.hasta)}`} filas={todosLosMeses(d.meses, d.desde, d.hasta)} extra={<p className="ar__total">{money(d.vendido)}</p>} />
          <Anillo titulo="Cartera" sub="De lo vendido en estas fechas" filas={[{ etiqueta: "Cobrado", monto: Math.max(0, d.vendido - pendiente) }, { etiqueta: "Por cobrar", monto: pendiente }]} />
        </div>
        <div className="dk-fila">
          <Barras titulo="Lo más vendido" sub="Por monto" filas={d.productos.slice(0, 6)} nombre={prettyModel} unidad="unid." />
          <Anillo titulo="Formas de pago" sub="Cómo paga la gente" filas={d.formas} />
        </div>
        <div className="dk-fila">
          <Semana filas={DIAS.map((etiqueta, i) => ({ n: 0, monto: 0, ...d.dias.find((f) => f.dia === i + 1), etiqueta }))} />
          <Cuenta titulo="Resultado del período" sub="Lo cobrado menos lo gastado" filas={[["Cobrado", money(d.cobrado)], ["Compras", `- ${money(d.compras)}`], ["Gastos", `- ${money(d.gastos)}`],
            [d.utilidad < 0 ? "Faltante" : "Ganancia", money(d.utilidad), d.utilidad < 0 ? "es-total es-mal" : "es-total"]]}
            pie={d.entregas.dias == null ? null : `Los lentes se entregan en ${d.entregas.dias} días en promedio.`} />
        </div>
        <Cuenta clase="cuenta--fila" titulo="Inventario hoy" sub={<Link to="/admin/inventario">Ver inventario</Link>} filas={[["Invertido, al costo", money(d.inventario.costo)], ["Valor a precio de venta", money(d.inventario.venta)],
          ["Ganancia posible", money(Math.max(0, d.inventario.venta - d.inventario.costo))], ["Con poco stock", d.inventario.bajos], ["Agotados", d.inventario.agotados]]} />
      </>}
    </>
  );
}
