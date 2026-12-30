import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, money, todayISO } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, Field, Importe, PageHead, Skeleton, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";
import { Buscar, useFiltro } from "../Buscar.jsx";
import { confirmar } from "../Alertas.jsx";
import { Acciones } from "../Acciones.jsx";

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const Resultado = ({ d }) => d === 0 ? <Badge tone="ok">Cuadra</Badge> : d > 0 ? <Badge tone="warn">Sobran {money(d)}</Badge> : <Badge tone="bad">Faltan {money(-d)}</Badge>;

const CAT = { alquiler: "Alquiler", servicios: "Servicios básicos", salarios: "Salarios", transporte: "Transporte", publicidad: "Publicidad", mantenimiento: "Mantenimiento", impuestos: "Impuestos", otros: "Otros" };

function Gastos({ fecha, lista, puedeAnular, onCambio }) {
  const toast = useToast();
  const cat = useApi("/admin/catalogos");
  const formas = (cat.data?.tiposPago ?? []).filter((p) => puedeAnular || /efectivo/i.test(p.nombre));
  const vacio = { categoria: "otros", concepto: "", monto: "", tipoPagoId: "" };
  const [g, setG] = useState(vacio); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [editado, setEditado] = useState(null);
  const set = (k) => (e) => setG((x) => ({ ...x, [k]: e.target.value }));
  async function guardar(e) {
    e.preventDefault(); setMsg("");
    if (!(Number(g.monto) > 0)) return setMsg("Escribe un monto mayor que cero");
    setBusy(true);
    try {
      await api(editado ? `/admin/caja/gastos/${editado}` : "/admin/caja/gastos", { method: editado ? "PUT" : "POST", body: { ...g, fecha, monto: Number(g.monto), tipoPagoId: Number(g.tipoPagoId || formas[0]?.id) } });
      toast(editado ? "Gasto actualizado" : "Gasto registrado"); setG(vacio); setEditado(null); onCambio();
    } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  function editar(x) { setEditado(x.id); setMsg(""); setG({ categoria: x.categoria, concepto: x.concepto, monto: String(x.monto), tipoPagoId: String(x.tipoPagoId ?? "") }); }
  async function activar(x) {
    try { await api(`/admin/caja/gastos/${x.id}/activar`, { method: "POST", body: {} }); toast("Gasto activado"); onCambio(); } catch (er) { toast(er.message, "bad"); }
  }
  async function anular(x) {
    if (!(await confirmar(`¿Anular el gasto “${x.concepto}” por ${money(x.monto)}?`))) return;
    try { await api(`/admin/caja/gastos/${x.id}`, { method: "DELETE" }); toast("Gasto anulado"); onCambio(); } catch (er) { toast(er.message, "bad"); }
  }
  return (
    <section className="panel"><h2>Gastos del {fmtDate(fecha)}</h2>
      {lista.length === 0 ? <p className="muted">Sin gastos ese día.</p> : (
        <div className="scroll-x"><table className="table"><thead><tr><th>Concepto</th><th>Categoría</th><th>Forma</th><th className="r">Monto</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
          <tbody>{lista.map((x) => <tr key={x.id}><td>{x.concepto} {x.anulado && <Badge tone="bad">Anulado</Badge>}</td><td>{CAT[x.categoria]}</td><td>{x.forma ?? ""}</td><td className="r num">{money(x.monto)}</td>
            <td className="acts">{puedeAnular && <Acciones anulado={x.anulado} onEditar={() => editar(x)} onAnular={() => anular(x)} onActivar={() => activar(x)} />}</td></tr>)}</tbody></table></div>)}
      <form className="form-a" onSubmit={guardar}>
        <div className="grid-2">
          <Field label="Concepto"><input value={g.concepto} onChange={(e) => setG((x) => ({ ...x, concepto: maskTexto(e.target.value) }))} maxLength={160} required placeholder="Ej. Recibo de energía" /></Field>
          <Field label="Categoría"><select value={g.categoria} onChange={set("categoria")}>{Object.entries(CAT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </div>
        <div className="grid-2">
          <Field label="Monto"><Importe value={g.monto} onChange={(v) => setG((x) => ({ ...x, monto: v }))} required /></Field>
          <Field label="Forma de pago"><select value={g.tipoPagoId} onChange={set("tipoPagoId")}>{formas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
        </div>
        {msg && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button type="submit" busy={busy}>{editado ? "Guardar cambios" : "Registrar gasto"}</Button>{editado && <Button variant="ghost" onClick={() => { setEditado(null); setG(vacio); }}>Cancelar</Button>}</div>
      </form>
    </section>
  );
}

const VENTAS = [["dia", "Solo las del día"], ["todas", "Todas hasta ese día"]];
const COMPRAS = [["dia", "Solo las del día"], ["todas", "Todas hasta ese día"], ["no", "No salieron de la caja"]];
const enBlanco = (d) => ({ fondoInicial: String(d.fondoSugerido), otrasEntradas: "", otrasSalidas: "", contado: "", observaciones: "", ventasAlcance: "dia", comprasAlcance: "dia" });
const delCierre = (k) => ({ fondoInicial: String(k.fondoInicial), otrasEntradas: String(k.otrasEntradas), otrasSalidas: String(k.otrasSalidas),
  contado: String(k.contado), observaciones: k.observaciones ?? "", ventasAlcance: k.ventasAlcance, comprasAlcance: k.comprasAlcance });

export default function Caja() {
  useTitle("Cuadre de caja");
  const toast = useToast();
  const [fecha, setFecha] = useState(todayISO());
  const { data: d, error, loading, reload } = useApi(`/admin/caja?fecha=${fecha}`);
  const [f, setF] = useState({ fondoInicial: "", otrasEntradas: "", otrasSalidas: "", contado: "", observaciones: "", ventasAlcance: "dia", comprasAlcance: "dia" });
  const [editando, setEditando] = useState(false);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const pon = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  // El formulario solo se reinicia al cambiar de día o de cierre: registrar un gasto no borra lo escrito.
  const cargado = useRef("");
  useEffect(() => {
    if (!d) return;
    const clave = `${d.fecha}:${d.cierre?.id ?? "nuevo"}`;
    if (cargado.current === clave) return;
    cargado.current = clave;
    setF(d.cierre ? delCierre(d.cierre) : enBlanco(d)); setEditando(false); setMsg("");
  }, [d]);

  const fil = useFiltro(d?.historial, (h) => [fmtDate(h.fecha), h.esperado, h.contado, h.anulado ? "Anulado" : h.diferencia === 0 ? "Cuadra" : h.diferencia > 0 ? "Sobran" : "Faltan"]);
  const listo = d && d.fecha === fecha;
  const cierre = listo ? d.cierre : null;
  const soloVer = !!cierre && !editando;
  const ventas = !listo ? 0 : soloVer ? cierre.cobros : d.ventas[f.ventasAlcance];
  const compras = !listo ? 0 : soloVer ? cierre.compras : d.compras[f.comprasAlcance];
  const gastos = !listo ? 0 : soloVer ? cierre.gastos : d.gastos;
  const n = (v) => Number(v) || 0;
  const entradas = r2(n(f.fondoInicial) + ventas + n(f.otrasEntradas));
  const salidas = r2(compras + gastos + n(f.otrasSalidas));
  const esperado = soloVer ? cierre.esperado : r2(entradas - salidas);
  const diferencia = soloVer ? cierre.diferencia : f.contado === "" ? null : r2(n(f.contado) - esperado);

  async function cerrar(e) {
    e.preventDefault(); setMsg("");
    if (f.contado === "") return setMsg("Cuenta el efectivo de la gaveta y escribe cuánto hay");
    if (diferencia !== 0 && !f.observaciones.trim()) return setMsg("Hay una diferencia: explica el motivo en las observaciones");
    setBusy(true);
    try {
      await api(cierre ? `/admin/caja/${cierre.id}` : "/admin/caja", { method: cierre ? "PUT" : "POST", body: { ...f, fecha, fondoInicial: n(f.fondoInicial),
        otrasEntradas: n(f.otrasEntradas), otrasSalidas: n(f.otrasSalidas), contado: n(f.contado) } });
      toast(cierre ? "Cierre actualizado correctamente" : "Caja cerrada correctamente"); cargado.current = ""; reload();
    } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  async function anular(k) {
    if (!(await confirmar(`¿Anular el cierre del ${fmtDate(k.fecha)}? Quedará en el historial y el día se podrá cerrar otra vez.`))) return;
    try { await api(`/admin/caja/${k.id}/anular`, { method: "POST", body: {} }); toast("Cierre anulado"); cargado.current = ""; reload(); } catch (x) { toast(x.message, "bad"); }
  }
  async function activar(k) {
    try { await api(`/admin/caja/${k.id}/activar`, { method: "POST", body: {} }); toast("Cierre activado"); cargado.current = ""; reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const editar = (dia) => { const iso = String(dia).slice(0, 10); if (iso === fecha && d?.cierre) setEditando(true); else { cargado.current = ""; setFecha(iso); } window.scrollTo({ top: 0, behavior: "smooth" }); };
  const cancelar = () => { setF(delCierre(cierre)); setEditando(false); setMsg(""); };

  const escrito = (k, etiqueta, ayuda) => (
    <div className="caja__fila"><label htmlFor={`c-${k}`}>{etiqueta}<small>{ayuda}</small></label>
      <Importe id={`c-${k}`} value={f[k]} onChange={pon(k)} disabled={soloVer} /></div>);
  const automatico = (etiqueta, ayuda, valor, alcance) => (
    <div className="caja__fila"><span>{etiqueta}<small>{ayuda}</small>
      {alcance && <select aria-label={`${etiqueta} a incluir`} value={f[alcance[0]]} onChange={(e) => pon(alcance[0])(e.target.value)} disabled={soloVer}>
        {alcance[1].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</span>
      <output className="num">{money(valor)}</output></div>);

  return (
    <>
      <PageHead title="Cuadre de caja" sub="Compara el efectivo que hay en la gaveta con lo que debería haber según el sistema.">
        <Field label="Día"><input type="date" value={fecha} max={todayISO()} onChange={(e) => e.target.value && setFecha(e.target.value)} /></Field>
      </PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !listo && <Skeleton />}
      {listo && (
        <form className="panel caja" onSubmit={cerrar} noValidate data-enter>
          <header className="caja__cab">
            <h2>{cierre ? (editando ? "Editar cierre" : "Caja cerrada") : "Cerrar la caja"} <small>{fmtDate(fecha)}</small></h2>
            <dl className="caja__cobros" aria-label="Cobrado ese día">
              {d.formas.length === 0 ? <div><dt>Cobrado ese día</dt><dd className="num">{money(0)}</dd></div>
                : d.formas.map((x) => <div key={x.forma}><dt>{x.forma} ({x.n})</dt><dd className="num">{money(x.monto)}</dd></div>)}
            </dl>
          </header>
          <div className="caja__columnas">
            <section aria-label="Entradas"><h3>Entradas</h3>
              {escrito("fondoInicial", "Fondo inicial", "Lo que había al abrir")}
              {automatico("Ventas en efectivo", "Las transferencias y tarjetas no están en la gaveta", ventas, ["ventasAlcance", VENTAS])}
              {escrito("otrasEntradas", "Otras entradas", "Dinero que entró y no es un cobro")}
              <p className="caja__suma"><span>Total de entradas</span><strong className="num">{money(entradas)}</strong></p>
            </section>
            <section aria-label="Salidas"><h3>Salidas</h3>
              {automatico("Compras", "Mercadería registrada en Compras", compras, ["comprasAlcance", COMPRAS])}
              {automatico("Gastos en efectivo", "Los registrados abajo", gastos)}
              {escrito("otrasSalidas", "Otras salidas", "Depósitos al banco, retiros")}
              <p className="caja__suma"><span>Total de salidas</span><strong className="num">{money(salidas)}</strong></p>
            </section>
          </div>
          <div className="caja__cuadre">
            <div><span>Debe haber</span><strong className="num">{money(esperado)}</strong></div>
            <div><label htmlFor="c-contado">Efectivo contado</label><Importe id="c-contado" value={f.contado} onChange={pon("contado")} disabled={soloVer} /></div>
            <div role="status"><span>Resultado</span>{diferencia == null ? <em>Escribe lo contado</em> : <Resultado d={diferencia} />}</div>
          </div>
          <Field label="Observaciones" hint={diferencia && !soloVer ? "Obligatorio porque hay diferencia" : undefined}><input value={f.observaciones} disabled={soloVer} maxLength={300} onChange={(e) => pon("observaciones")(maskTexto(e.target.value))} /></Field>
          {cierre && <p className="muted">Cerrada por {cierre.usuario ?? "sin registro"}.</p>}
          {soloVer && (d.ventas[cierre.ventasAlcance] !== cierre.cobros || d.compras[cierre.comprasAlcance] !== cierre.compras || d.gastos !== cierre.gastos)
            && <p className="notice">Después del cierre cambiaron los movimientos de ese día. Edita el cierre para actualizarlo.</p>}
          {msg && <p className="field__error" role="alert">{msg}</p>}
          <div className="form-a__foot">
            {!soloVer && <Button type="submit" busy={busy}>{cierre ? "Guardar cambios" : "Cerrar caja"}</Button>}
            {editando && <Button variant="ghost" onClick={cancelar}>Cancelar</Button>}
            {soloVer && d.puedeReabrir && <><Button onClick={() => setEditando(true)}>Editar cierre</Button><Button variant="danger-soft" onClick={() => anular({ ...cierre, fecha })}>Anular</Button></>}
          </div>
        </form>
      )}
      {listo && <Gastos key={fecha} fecha={fecha} lista={d.listaGastos} puedeAnular={d.puedeReabrir} onCambio={reload} />}
      {listo && (
        <section className="panel"><h2>Últimos cierres</h2>
          {d.historial.length > 0 && <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /></div>}
          {d.historial.length === 0 ? <Empty title="Todavía no hay cierres" /> : (
            <div className="scroll-x"><table className="table"><thead><tr><th>Día</th><th className="r">Debía haber</th><th className="r">Se contó</th><th>Resultado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
              <tbody>{fil.visibles.map((h) => <tr key={h.id}><td>{fmtDate(h.fecha)}</td>
                <td className="r num">{money(h.esperado)}</td><td className="r num">{money(h.contado)}</td><td>{h.anulado ? <Badge tone="neutral">Anulado</Badge> : <Resultado d={h.diferencia} />}</td>
                <td className="acts">{d.puedeReabrir && <Acciones anulado={h.anulado} onEditar={() => editar(h.fecha)} onAnular={() => anular(h)} onActivar={() => activar(h)} />}</td></tr>)}</tbody></table></div>)}
        </section>
      )}
    </>
  );
}
