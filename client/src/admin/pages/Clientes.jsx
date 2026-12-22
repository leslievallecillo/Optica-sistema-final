import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { Button, Campo, Empty, ErrorBox, Field, Modal, PageHead, Pagination, Skeleton, Typeahead, erroresDe, useToast } from "../ui.jsx";
import { maskCedula, maskTelefono, maskLetras, maskNombreEmpresa, maskDireccion, maskTexto, maskRuc, maskCorreo, errCedula, errTelefono, errCorreo, errNombre, errDireccion, errRuc } from "../../lib/validar.js";
import { EstadoBadge } from "../ui.jsx";
import { fmtDate, money } from "../../lib/format.js";

const VACIO = { tipo: "natural", nombreCompleto: "", cedula: "", razonSocial: "", ruc: "", giroNegocio: "", representanteLegal: "", esAfiliada: false, descuentoCorporativo: 0, direccion: "", telefono: "", correo: "", empresaId: null, empresa: "" };

function FormCliente({ inicial, onClose, onSaved }) {
  const toast = useToast(); const nav = useNavigate();
  const [d, setD] = useState({ ...VACIO, ...inicial });
  const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const setV = (k) => (v) => { setD((s) => ({ ...s, [k]: v })); if (errs[k]) setErrs((x) => ({ ...x, [k]: undefined })); };
  async function save(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try {
      const r = await api(d.id ? `/admin/clientes/${d.id}` : "/admin/clientes", { method: d.id ? "PUT" : "POST", body: { ...d, descuentoCorporativo: Number(d.descuentoCorporativo) || 0 } });
      if (!d.id && r.data.expedienteId) {   // el cliente nuevo ya tiene su expediente: se abre para llenar el examen
        toast(`Cliente guardado. Se creó el expediente ${r.data.expediente}`);
        nav(`/admin/expedientes/${r.data.expedienteId}/editar`); return;
      }
      toast("Cliente guardado"); onSaved();
    } catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  const nat = d.tipo === "natural";
  return (
    <Modal title={d.id ? "Editar cliente" : "Nuevo cliente"} onClose={onClose}>
      <form className="form-a" onSubmit={save}>
        <fieldset className="seg"><legend>Tipo de cliente</legend>
          {[["natural", "Persona natural"], ["juridico", "Empresa"]].map(([v, l]) => (
            <label key={v}><input type="radio" name="tipo" checked={d.tipo === v} onChange={() => setD((s) => ({ ...s, tipo: v }))} /> {l}</label>))}
        </fieldset>
        {nat ? <>
          <Campo label="Nombre completo" required value={d.nombreCompleto} onChange={setV("nombreCompleto")} mask={maskLetras} check={errNombre} error={errs.nombreCompleto} maxLength={120} autoComplete="off" />
          <Campo label="Cédula" required value={d.cedula} onChange={setV("cedula")} mask={maskCedula} check={errCedula} error={errs.cedula} maxLength={16} placeholder="001-010190-0001A" hint="13 números y una letra. Se revisan el municipio, la fecha de nacimiento y la letra." autoComplete="off" />
        </> : <>
          <Campo label="Nombre de la empresa" required value={d.razonSocial} onChange={setV("razonSocial")} mask={maskNombreEmpresa} error={errs.razonSocial} maxLength={120} />
          <div className="grid-2">
            <Campo label="RUC" required value={d.ruc} onChange={setV("ruc")} mask={maskRuc} check={errRuc} error={errs.ruc} maxLength={14} placeholder="J0310000000000" />
            <Campo label="Giro del negocio" value={d.giroNegocio} onChange={setV("giroNegocio")} mask={maskTexto} error={errs.giroNegocio} maxLength={120} />
          </div>
          <Campo label="Representante legal" value={d.representanteLegal} onChange={setV("representanteLegal")} mask={maskLetras} check={errNombre} error={errs.representanteLegal} maxLength={120} />
          <div className="grid-2">
            <label className="check"><input type="checkbox" checked={d.esAfiliada} onChange={set("esAfiliada")} /> Empresa afiliada</label>
            <Field label="Descuento corporativo (%)" error={errs.descuentoCorporativo}><input type="number" min="0" max="100" step="0.5" value={d.descuentoCorporativo} onChange={set("descuentoCorporativo")} disabled={!d.esAfiliada} /></Field>
          </div>
        </>}
        {nat && <Typeahead label="Empresa a la que pertenece (opcional)" placeholder="Busque la empresa por nombre o RUC" minChars={1}
          fetcher={(q) => api(`/admin/clientes/buscar?q=${encodeURIComponent(q)}&tipo=juridico`).then((r) => r.data)} render={(c) => <><strong>{c.nombre}</strong> <small>{c.documento ?? ""}</small></>}
          onSelect={(c) => setD((s) => ({ ...s, empresaId: c.id, empresa: c.nombre }))}
          value={d.empresaId && <p className="chosen">Empresa: <strong>{d.empresa}</strong> <button type="button" className="linkish" onClick={() => setD((s) => ({ ...s, empresaId: null, empresa: "" }))}>Quitar</button></p>} />}
        <Campo label="Dirección" required value={d.direccion} onChange={setV("direccion")} mask={maskDireccion} check={errDireccion} error={errs.direccion} maxLength={200} placeholder="Barrio, calle y referencia" />
        <div className="grid-2">
          <Campo label="Teléfono" required type="tel" inputMode="numeric" value={d.telefono} onChange={setV("telefono")} mask={maskTelefono} check={errTelefono} error={errs.telefono} maxLength={9} placeholder="8877-6655" />
          <Campo label="Correo" type="email" value={d.correo} onChange={setV("correo")} mask={maskCorreo} check={errCorreo} error={errs.correo} maxLength={120} placeholder="nombre@correo.com" />
        </div>
        {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

function Personas({ empresaId, onAbrir }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { data, loading } = useApi(`/admin/clientes/${empresaId}/personas?${new URLSearchParams(dq ? { q: dq } : {})}`);
  return (
    <>
      <h3>Personas de esta empresa</h3>
      <Field label="Buscar persona"><input type="search" value={q} onChange={(e) => setQ(maskLetras(e.target.value))} placeholder="Nombre, cédula o teléfono" /></Field>
      {data && data.length === 0 ? <p className="muted">{dq ? "Ninguna persona coincide." : "Aún no hay personas asociadas. Al crear o editar una persona, elija esta empresa."}</p> : (
        <table className="table table--click" aria-busy={loading}><thead><tr><th>Nombre</th><th>Cédula</th><th>Teléfono</th></tr></thead>
          <tbody>{data?.map((p) => <tr key={p.id}><td><button type="button" className="linkish" onClick={() => onAbrir(p.id)}>{p.nombre}</button></td><td className="num">{p.cedula ?? ""}</td><td className="num">{p.telefono ?? ""}</td></tr>)}</tbody></table>)}
    </>
  );
}

function Detalle({ id, onClose, onEdit, onAbrir }) {
  const { data, error, loading } = useApi(`/admin/clientes/${id}`);
  return (
    <Modal title={data?.nombre ?? "Cliente"} onClose={onClose} wide>
      {loading && <Skeleton rows={4} />}{error && <ErrorBox error={error} />}
      {data && <>
        <dl className="facts-a">
          <div><dt>{data.tipo === "natural" ? "Cédula" : "RUC"}</dt><dd>{data.cedula ?? data.ruc ?? "Sin registrar"}</dd></div>
          <div><dt>Teléfono</dt><dd>{data.telefono ?? "Sin registrar"}</dd></div>
          <div><dt>Dirección</dt><dd>{data.direccion ?? "Sin registrar"}</dd></div>
          {data.correo && <div><dt>Correo</dt><dd>{data.correo}</dd></div>}
          {data.empresa && <div><dt>Empresa</dt><dd>{data.empresa}</dd></div>}
        </dl>
        <div className="actions-a">
          <Link className="abtn abtn--primary" to={`/admin/clientes/nuevo-expediente?clienteId=${data.id}`}>Nuevo expediente</Link>
          <Link className="abtn abtn--ghost" to={`/admin/ventas/nueva?clienteId=${data.id}`}>Nueva venta</Link>
          <Button variant="ghost" onClick={() => onEdit(data)}>Editar datos</Button>
        </div>
        {data.tipo === "juridico" && <Personas empresaId={data.id} onAbrir={onAbrir} />}
        <h3>Expedientes</h3>
        {data.expedientes.length === 0 ? <p className="muted">Aún no tiene expedientes.</p> : (
          <table className="table"><thead><tr><th>Número</th><th>Beneficiario</th><th>Examen</th><th>Estado</th></tr></thead>
            <tbody>{data.expedientes.map((e) => <tr key={e.id}><td><Link to={`/admin/expedientes/${e.id}`}>{e.numero}</Link></td><td>{e.beneficiario}</td><td>{fmtDate(e.fechaExamen)}</td><td><EstadoBadge estado={e.estado} /></td></tr>)}</tbody></table>)}
        <h3>Ventas</h3>
        {data.ventas.length === 0 ? <p className="muted">Aún no tiene ventas.</p> : (
          <table className="table"><thead><tr><th>Número</th><th>Fecha</th><th className="r">Total</th><th className="r">Saldo</th><th>Estado</th></tr></thead>
            <tbody>{data.ventas.map((v) => <tr key={v.id}><td><Link to={`/admin/ventas/${v.id}`}>{v.numero}</Link></td><td>{fmtDate(v.fecha)}</td><td className="r num">{money(v.total)}</td><td className="r num">{money(v.total - v.pagado)}</td><td><EstadoBadge estado={v.estado} /></td></tr>)}</tbody></table>)}
      </>}
    </Modal>
  );
}

export default function Clientes() {
  useTitle("Clientes");
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? ""; const page = params.get("page") ?? "1";
  const [texto, setTexto] = useState(q);
  const dq = useDebounced(texto);
  useEffect(() => { if (dq !== q) { const n = new URLSearchParams(params); dq ? n.set("q", dq) : n.delete("q"); n.delete("page"); setParams(n, { replace: true }); } }, [dq]); // eslint-disable-line
  const [vista, setVista] = useState(null);   // {modo:'form'|'detalle', ...}
  const { data, meta, error, loading, reload } = useApi(`/admin/clientes?${new URLSearchParams({ ...(q && { q }), page })}`);
  const goPage = useCallback((p) => { const n = new URLSearchParams(params); n.set("page", p); setParams(n); }, [params, setParams]);
  return (
    <>
      <PageHead title="Clientes" sub="Personas y empresas. Desde aquí se abre un expediente o una venta.">
        <Link className="abtn abtn--ghost" to="/admin/clientes/nuevo-expediente">Nuevo expediente</Link>
        <Button onClick={() => setVista({ modo: "form" })}>Nuevo cliente</Button>
      </PageHead>
      <div className="toolbar"><Field label="Buscar cliente"><input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nombre, cédula, RUC o teléfono" /></Field></div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title={q ? "Ningún cliente coincide" : "Aún no hay clientes"}><Button onClick={() => setVista({ modo: "form" })}>Registrar el primero</Button></Empty> : (
        <table className="table table--click" aria-busy={loading}>
          <thead><tr><th>Cliente</th><th>Documento</th><th>Teléfono</th><th>Tipo</th><th>Empresa</th></tr></thead>
          <tbody>{data.map((c) => (
            <tr key={c.id}><td><button type="button" className="linkish" onClick={() => setVista({ modo: "detalle", id: c.id })}>{c.nombre}</button></td>
              <td className="num">{c.cedula ?? c.ruc ?? ""}</td><td className="num">{c.telefono ?? ""}</td><td>{c.tipo === "natural" ? "Persona" : "Empresa"}</td><td>{c.tipo === "juridico" ? (c.personas ? `${c.personas} persona${c.personas === 1 ? "" : "s"}` : "") : (c.empresa ?? "")}</td></tr>))}</tbody>
        </table>))}
      <Pagination meta={meta} onPage={goPage} />
      {vista?.modo === "form" && <FormCliente inicial={vista.cliente} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); }} />}
      {vista?.modo === "detalle" && <Detalle key={vista.id} id={vista.id} onClose={() => setVista(null)} onEdit={(c) => setVista({ modo: "form", cliente: c })} onAbrir={(pid) => setVista({ modo: "detalle", id: pid })} />}
    </>
  );
}
