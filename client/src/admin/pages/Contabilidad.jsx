import { useCallback, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money } from "../../lib/format.js";
import { Button, Empty, ErrorBox, Field, Modal, PageHead, Pagination, Skeleton, erroresDe, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";

const CAT = { alquiler: "Alquiler", servicios: "Servicios básicos", salarios: "Salarios", transporte: "Transporte", publicidad: "Publicidad", mantenimiento: "Mantenimiento", impuestos: "Impuestos", otros: "Otros" };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesCorto = (m) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const hoy = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Managua" });

function Barras({ serie }) {
  const W = 760, H = 240, L = 56, B = 26, T = 10;
  const egr = (s) => s.compras + s.gastos;
  const max = Math.max(1, ...serie.flatMap((s) => [s.ingresos, egr(s)]));
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  const paso = mag * (max / mag > 5 ? 2 : 1) / 2 || 1;
  const techo = Math.ceil(max / paso) * paso;
  const y = (v) => T + (H - T - B) * (1 - v / techo);
  const ancho = (W - L) / serie.length;
  const ticks = Array.from({ length: Math.round(techo / paso) + 1 }, (_, i) => i * paso);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Ingresos y egresos por mes" className="chart">
      {ticks.map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} className="chart__grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="chart__tick">{t >= 1000 ? `${t / 1000}k` : t}</text></g>)}
      {serie.map((s, i) => {
        const x = L + i * ancho + ancho * 0.15, w = (ancho * 0.7) / 2;
        return (
          <g key={s.mes}>
            <rect x={x} y={y(s.ingresos)} width={w} height={H - B - y(s.ingresos)} className="chart__v"><title>{`${mesCorto(s.mes)}: ingresos ${money(s.ingresos)}`}</title></rect>
            <rect x={x + w + 2} y={y(egr(s))} width={w} height={H - B - y(egr(s))} className="chart__c"><title>{`${mesCorto(s.mes)}: egresos ${money(egr(s))}`}</title></rect>
            <text x={L + i * ancho + ancho / 2} y={H - 8} textAnchor="middle" className="chart__tick">{mesCorto(s.mes)}</text>
          </g>);
      })}
    </svg>
  );
}

function Resumen({ d }) {
  const hayDatos = d.ingresos > 0 || d.egresos > 0;
  return (
    <>
      <dl className="kpis kpis--3">
        <div><dt>Ingresos</dt><dd className="num pos">{money(d.ingresos)}</dd><p className="muted">Lo cobrado a clientes</p></div>
        <div><dt>Egresos</dt><dd className="num neg">{money(d.egresos)}</dd><p className="muted">Compras {money(d.compras)} y gastos {money(d.gastos)}</p></div>
        <div className={d.utilidad < 0 ? "is-warn" : ""}><dt>Utilidad</dt><dd className={`num ${d.utilidad < 0 ? "neg" : "pos"}`}>{money(d.utilidad)}</dd><p className="muted">Ingresos menos egresos{d.ingresos ? ` · margen ${d.margen} %` : ""}</p></div>
      </dl>
      {!hayDatos && <p className="notice">No hay movimientos en estas fechas. Cambie el período o registre cobros, compras o gastos.</p>}
      <section className="panel"><h2>Ingresos y egresos por mes</h2>
        <ul className="legend"><li><span className="sw sw--v" /> Ingresos</li><li><span className="sw sw--c" /> Egresos (compras y gastos)</li></ul>
        <Barras serie={d.serie} />
      </section>
      {d.porCategoria.length > 0 && (
        <section className="panel"><h2>En qué se gastó</h2>
          <table className="table"><tbody>{d.porCategoria.map((g) => <tr key={g.categoria}><td>{CAT[g.categoria] ?? g.categoria}</td><td className="r num">{money(g.monto)}</td></tr>)}</tbody></table>
        </section>)}
    </>
  );
}

function Movimientos({ desde, hasta }) {
  const [tipo, setTipo] = useState(""); const [page, setPage] = useState(1);
  const { data, meta, error, loading, reload } = useApi(`/admin/contabilidad/movimientos?${new URLSearchParams({ desde, hasta, page, ...(tipo && { tipo }) })}`);
  return (
    <>
      <div className="toolbar">
        <Field label="Mostrar"><select value={tipo} onChange={(e) => { setTipo(e.target.value); setPage(1); }}><option value="">Ingresos y egresos</option><option value="ingreso">Solo ingresos</option><option value="egreso">Solo egresos</option></select></Field>
        {meta && <p className="toolbar__sum">Ingresos <strong className="num pos">{money(meta.ingresos)}</strong> · Egresos <strong className="num neg">{money(meta.egresos)}</strong> · Neto <strong className="num">{money(meta.ingresos - meta.egresos)}</strong></p>}
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay movimientos en estas fechas" /> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr><th>Fecha</th><th>Concepto</th><th>Forma</th><th className="r">Ingreso</th><th className="r">Egreso</th></tr></thead>
          <tbody>{data.map((m, i) => <tr key={i}><td>{fmtDate(m.fecha)}</td><td>{m.concepto}</td><td>{m.forma}</td>
            <td className="r num pos">{m.tipo === "ingreso" ? money(m.monto) : ""}</td><td className="r num neg">{m.tipo === "egreso" ? money(m.monto) : ""}</td></tr>)}</tbody>
        </table></div>))}
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}

function Gastos({ desde, hasta }) {
  const toast = useToast(); const [page, setPage] = useState(1);
  const { data, meta, error, loading, reload } = useApi(`/admin/contabilidad/gastos?${new URLSearchParams({ desde, hasta, page })}`);
  const cat = useApi("/admin/catalogos");
  const [form, setForm] = useState(null); const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const nuevo = () => { setErrs({}); setMsg(""); setForm({ fecha: hoy(), categoria: "servicios", concepto: "", monto: "", tipoPagoId: String(cat.data?.tiposPago[0]?.id ?? "") }); };
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try {
      await api("/admin/contabilidad/gastos", { method: "POST", body: { ...form, monto: form.monto === "" ? undefined : Number(form.monto), tipoPagoId: form.tipoPagoId ? Number(form.tipoPagoId) : null } });
      toast("Gasto registrado correctamente"); setForm(null); reload();
    } catch (x) { setErrs(erroresDe(x)); setMsg(x.message); }
    setBusy(false);
  }
  const anular = useCallback(async (g) => {
    if (!window.confirm(`¿Anular el gasto “${g.concepto}” por ${money(g.monto)}?`)) return;
    try { await api(`/admin/contabilidad/gastos/${g.id}`, { method: "DELETE" }); toast("Gasto anulado correctamente"); reload(); } catch (x) { toast(x.message, "bad"); }
  }, [reload, toast]);
  const set = (k) => (e) => setForm((s) => ({ ...s, [k]: e.target.value }));
  return (
    <>
      <div className="toolbar"><p className="muted grow">Alquiler, servicios, salarios y otros gastos del negocio. Las compras de mercadería se registran en Compras.</p><Button onClick={nuevo}>Registrar gasto</Button></div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay gastos en estas fechas"><Button onClick={nuevo}>Registrar el primero</Button></Empty> : (
        <div className="scroll-x"><table className="table" aria-busy={loading}>
          <thead><tr><th>Fecha</th><th>Categoría</th><th>Concepto</th><th>Forma</th><th className="r">Monto</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{data.map((g) => <tr key={g.id}><td>{fmtDate(g.fecha)}</td><td>{CAT[g.categoria]}</td><td>{g.concepto}</td><td>{g.forma ?? ""}</td><td className="r num">{money(g.monto)}</td>
            <td className="r"><Button variant="ghost" onClick={() => anular(g)}>Anular</Button></td></tr>)}</tbody>
        </table></div>))}
      <Pagination meta={meta} onPage={setPage} />
      {form && (
        <Modal title="Registrar gasto" onClose={() => setForm(null)}>
          <form className="form-a" onSubmit={guardar} noValidate>
            <div className="grid-2">
              <Field label="Fecha" error={errs.fecha}><input type="date" max={hoy()} value={form.fecha} onChange={set("fecha")} required /></Field>
              <Field label="Categoría" error={errs.categoria}><select value={form.categoria} onChange={set("categoria")}>{Object.entries(CAT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            </div>
            <Field label="Concepto" error={errs.concepto}><input value={form.concepto} onChange={(e) => setForm((s) => ({ ...s, concepto: maskTexto(e.target.value) }))} maxLength={160} required placeholder="Ej. Recibo de energía de diciembre" /></Field>
            <div className="grid-2">
              <Field label="Monto" error={errs.monto}><input type="number" inputMode="decimal" min="0.01" max="100000000" step="0.01" value={form.monto} onChange={set("monto")} required /></Field>
              <Field label="Forma de pago"><select value={form.tipoPagoId} onChange={set("tipoPagoId")}>{cat.data?.tiposPago.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
            </div>
            {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
            <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancelar</Button></div>
          </form>
        </Modal>)}
    </>
  );
}

export default function Contabilidad() {
  useTitle("Ingresos y egresos");
  const [tab, setTab] = useState("resumen");
  const [desde, setDesde] = useState(`${hoy().slice(0, 4)}-01-01`); const [hasta, setHasta] = useState(hoy());
  const valido = desde && hasta && desde <= hasta;
  const { data, error, loading, reload } = useApi(valido && tab === "resumen" ? `/admin/contabilidad/resumen?desde=${desde}&hasta=${hasta}` : null);
  const preset = (k) => { const h = hoy(); setHasta(h); setDesde(k === "mes" ? `${h.slice(0, 7)}-01` : k === "anio" ? `${h.slice(0, 4)}-01-01` : (() => { const d = new Date(`${h}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 11); d.setUTCDate(1); return d.toISOString().slice(0, 10); })()); };
  return (
    <>
      <PageHead title="Ingresos y egresos" sub="Cuánto entra, cuánto sale y cuánto queda, con los cobros, compras y gastos registrados." />
      <div className="toolbar">
        <Field label="Desde"><input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} /></Field>
        <Field label="Hasta"><input type="date" value={hasta} min={desde || undefined} max={hoy()} onChange={(e) => setHasta(e.target.value)} /></Field>
        <div className="chips" role="group" aria-label="Períodos rápidos">
          <button type="button" className="chip" onClick={() => preset("mes")}>Este mes</button>
          <button type="button" className="chip" onClick={() => preset("anio")}>Este año</button>
          <button type="button" className="chip" onClick={() => preset("12")}>Últimos 12 meses</button>
        </div>
      </div>
      {!valido && <p className="field__error" role="alert">La fecha inicial no puede ser mayor que la final.</p>}
      <div className="tabs-a" role="tablist" aria-label="Secciones">
        {[["resumen", "Resumen"], ["movimientos", "Movimientos"], ["gastos", "Registrar gastos"]].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>))}
      </div>
      {valido && tab === "resumen" && <>
        {error && <ErrorBox error={error} onRetry={reload} />}
        {loading && !data && <Skeleton />}
        {data && <Resumen d={data} />}
      </>}
      {valido && tab === "movimientos" && <Movimientos desde={desde} hasta={hasta} />}
      {valido && tab === "gastos" && <Gastos desde={desde} hasta={hasta} />}
    </>
  );
}
