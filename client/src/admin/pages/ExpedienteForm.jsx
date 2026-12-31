import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { money, prettyModel, todayISO } from "../../lib/format.js";
import { Button, Campo, ErrorBox, FormMsg, Field, PageHead, Skeleton, Typeahead, erroresDe, useToast } from "../ui.jsx";
import { maskCedula, maskTelefono, maskNombre, maskLetras, maskDireccion, maskTexto, maskCodigo, errCedula, errTelefono, errNombre, errDireccion } from "../../lib/validar.js";

const CAMPOS = [["esf", "ESF", "-30 a 30"], ["cil", "CIL", "-15 a 15"], ["eje", "EJE", "0 a 180"], ["add", "ADD", "0 a 5"], ["prisma", "PRISMA", ""], ["av", "AV", "ej. 20/20"], ["dp", "DP", "mm"], ["alt", "ALT", "mm"]];
const OJO0 = { esf: "", cil: "", eje: "", add: "", prisma: "", av: "", dp: "", alt: "" };
// Medidas: números con signo y decimales; AV y prisma admiten letras, números y . / + -
const soloMedida = (k, v) => (k === "prisma" || k === "av" ? v.replace(/[^A-Za-z0-9 ./+-]/g, "") : v.replace(/[^0-9.,+-]/g, "").replace(",", "."));
const str = (o = {}) => Object.fromEntries(Object.keys(OJO0).map((k) => [k, o[k] == null ? "" : String(o[k])]));

export default function ExpedienteForm() {
  const { id } = useParams();
  const editando = !!id;
  useTitle(editando ? "Editar expediente" : "Nuevo expediente");
  const nav = useNavigate(); const toast = useToast();
  const [sp] = useSearchParams();
  const cat = useApi("/admin/catalogos");
  const copiar = !editando && sp.get("copiar");
  const exp = useApi(editando || copiar ? `/admin/expedientes/${id ?? copiar}` : null);
  const cliQ = useApi(!editando && sp.get("clienteId") ? `/admin/clientes/${sp.get("clienteId")}` : null);

  const [modo, setModo] = useState("nuevo");   // cliente: nuevo | existente
  const [cliente, setCliente] = useState(null);
  const [nuevo, setNuevo] = useState({ nombreCompleto: "", cedula: "", direccion: "", telefono: "" });
  const [benef, setBenef] = useState({ mismo: true, nombre: "", cedula: "", parentesco: "" });
  const [fecha, setFecha] = useState(todayISO());
  const [od, setOd] = useState(OJO0); const [oi, setOi] = useState(OJO0);
  const [tipoLente, setTipoLente] = useState(""); const [materiales, setMateriales] = useState([]); const [tratamientoId, setTratamientoId] = useState("");
  const [obs, setObs] = useState(""); const [monturaSel, setMonturaSel] = useState(null); const [codigoAro, setCodigoAro] = useState("");
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);

  useEffect(() => { if (cliQ.data) { setModo("existente"); setCliente({ id: cliQ.data.id, nombre: cliQ.data.nombre, documento: cliQ.data.cedula ?? cliQ.data.ruc }); } }, [cliQ.data]);
  useEffect(() => {
    const e = exp.data; if (!e) return;
    setModo("existente"); setCliente({ id: e.clienteId, nombre: e.cliente, documento: e.clienteCedula });
    const mismo = e.beneficiario === e.cliente;
    setBenef({ mismo, nombre: mismo ? "" : e.beneficiario, cedula: mismo ? "" : (e.beneficiarioCedula ?? ""), parentesco: e.parentesco ?? "" });
    setFecha(copiar ? todayISO() : e.fechaExamen); setOd(str(e.od)); setOi(str(e.oi)); setTipoLente(e.tipoLente ?? ""); setMateriales(e.materiales ?? []);
    setTratamientoId(e.tratamientoId ? String(e.tratamientoId) : ""); setObs(e.observaciones ?? ""); setCodigoAro(e.codigoAro ?? "");
    if (e.productoId) setMonturaSel({ id: e.productoId, modelo: e.monturaModelo, color: e.monturaColor, codigo: e.codigoAro });
  }, [exp.data]);

  const buscarClientes = useCallback((q) => api(`/admin/clientes/buscar?q=${encodeURIComponent(q)}`).then((r) => r.data), []);
  const buscarAros = useCallback((q) => api(`/admin/inventario/productos?categoria=aros&q=${encodeURIComponent(q)}&limit=8`).then((r) => r.data), []);

  const precio = useMemo(() => {
    const c = cat.data; if (!c || !tipoLente) return null;
    const base = c.tiposLente.find((t) => t.codigo === tipoLente)?.precio ?? 0;
    const mats = c.materiales.filter((m) => materiales.includes(m.codigo)).reduce((s, m) => s + m.recargo, 0);
    const tr = c.tratamientos.find((t) => String(t.id) === tratamientoId)?.precio ?? 0;
    return { base, mats, tr, total: base + mats + tr };
  }, [cat.data, tipoLente, materiales, tratamientoId]);

  async function guardar(e) {
    e.preventDefault(); setErrs({}); setMsg("");
    if (modo === "existente" && !cliente) { setErrs({ clienteId: "Busca y elige al cliente" }); return; }
    setBusy(true);
    const body = {
      ...(modo === "existente" ? { clienteId: cliente.id } : { cliente: { tipo: "natural", ...nuevo } }),
      beneficiario: benef.mismo ? { mismo: true } : benef, fechaExamen: fecha || undefined, od, oi, tipoLente: tipoLente || null, materiales,
      tratamientoId: tratamientoId ? Number(tratamientoId) : null, observaciones: obs, productoId: monturaSel?.id ?? null, codigoAro,
    };
    try {
      const r = await api(editando ? `/admin/expedientes/${id}` : "/admin/expedientes", { method: editando ? "PUT" : "POST", body });
      toast(editando ? "Expediente actualizado correctamente" : `Expediente ${r.data.numero} registrado correctamente`);
      nav(`/admin/expedientes/${editando ? id : r.data.id}`);
    } catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  const ojo = (lado, v, setV) => (
    <tr><th scope="row">{lado}</th>{CAMPOS.map(([k, l]) => (
      <td key={k}><input aria-label={`${l} ${lado}`} inputMode={k === "prisma" || k === "av" ? "text" : "decimal"} value={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: soloMedida(k, e.target.value) }))} maxLength={k === "prisma" || k === "av" ? 20 : 6} />
        {errs[`${lado.toLowerCase()}.${k}`] && <span className="field__error">{errs[`${lado.toLowerCase()}.${k}`]}</span>}</td>))}</tr>
  );
  if (editando && exp.loading) return <Skeleton />;
  if (exp.error) return <ErrorBox error={exp.error} />;

  return (
    <>
      <PageHead title={editando ? "Editar expediente" : "Nuevo expediente"} sub={editando ? exp.data?.numero : "Datos del cliente, medidas optométricas y lente en un solo paso."}><Button variant="ghost" onClick={() => nav("/admin/expedientes")}>Volver</Button></PageHead>
      <form className="exp" onSubmit={guardar} noValidate>
        <fieldset className="panel"><legend>Cliente</legend>
          {editando ? <p><strong>{cliente?.nombre}</strong></p> : <>
            <div className="seg"><label><input type="radio" checked={modo === "nuevo"} onChange={() => setModo("nuevo")} /> Cliente nuevo</label>
              <label><input type="radio" checked={modo === "existente"} onChange={() => setModo("existente")} /> Cliente existente</label></div>
            {modo === "nuevo" ? (
              <div className="grid-2">
                <Campo label="Nombre completo" required value={nuevo.nombreCompleto} onChange={(v) => setNuevo((s) => ({ ...s, nombreCompleto: v }))} mask={maskNombre} check={errNombre} error={errs["cliente.nombreCompleto"] ?? errs.cliente} maxLength={120} autoComplete="off" />
                <Campo label="Cédula" required value={nuevo.cedula} onChange={(v) => setNuevo((s) => ({ ...s, cedula: v }))} mask={maskCedula} check={errCedula} error={errs["cliente.cedula"]} maxLength={16} placeholder="001-010190-0001A" autoComplete="off" />
                <Campo label="Dirección" required value={nuevo.direccion} onChange={(v) => setNuevo((s) => ({ ...s, direccion: v }))} mask={maskDireccion} check={errDireccion} error={errs["cliente.direccion"]} maxLength={200} />
                <Campo label="Teléfono" required type="tel" inputMode="numeric" value={nuevo.telefono} onChange={(v) => setNuevo((s) => ({ ...s, telefono: v }))} mask={maskTelefono} check={errTelefono} error={errs["cliente.telefono"]} maxLength={20} placeholder="8877-6655" />
              </div>
            ) : (
              <Typeahead label="Buscar cliente" placeholder="Nombre, cédula o teléfono" fetcher={buscarClientes} render={(c) => <><strong>{c.nombre}</strong> <small>{c.documento ?? ""} {c.telefono ?? ""}</small></>}
                onSelect={(c) => setCliente(c)} value={cliente && <p className="chosen">Cliente elegido: <strong>{cliente.nombre}</strong></p>} />
            )}
            {errs.clienteId && <p className="field__error">{errs.clienteId}</p>}
          </>}
        </fieldset>

        <fieldset className="panel"><legend>Beneficiario</legend>
          <label className="check"><input type="checkbox" checked={benef.mismo} onChange={(e) => setBenef((s) => ({ ...s, mismo: e.target.checked }))} /> Los lentes son para el mismo cliente</label>
          {!benef.mismo && <div className="grid-3">
            <Campo label="Nombre del beneficiario" required value={benef.nombre} onChange={(v) => setBenef((s) => ({ ...s, nombre: v }))} mask={maskNombre} check={errNombre} error={errs["beneficiario.nombre"]} maxLength={120} />
            <Campo label="Cédula (si tiene)" value={benef.cedula} onChange={(v) => setBenef((s) => ({ ...s, cedula: v }))} mask={maskCedula} check={errCedula} error={errs["beneficiario.cedula"]} maxLength={16} placeholder="Los menores no tienen" />
            <Campo label="Parentesco" value={benef.parentesco} onChange={(v) => setBenef((s) => ({ ...s, parentesco: v }))} mask={maskLetras} error={errs["beneficiario.parentesco"]} maxLength={40} placeholder="Hijo, madre…" />
          </div>}
          <Field label="Fecha del examen" className="narrow" error={errs.fechaExamen}><input type="date" value={fecha} max={todayISO()} onChange={(e) => setFecha(e.target.value)} /></Field>
        </fieldset>

        <fieldset className="panel"><legend>Cuadro de refracción</legend>
          <div className="scroll-x"><table className="refrac">
            <thead><tr><th><span className="visually-hidden">Ojo</span></th>{CAMPOS.map(([k, l, h]) => <th key={k} scope="col">{l}<small>{h}</small></th>)}</tr></thead>
            <tbody>{ojo("OD", od, setOd)}{ojo("OI", oi, setOi)}</tbody>
          </table></div>
        </fieldset>

        <fieldset className="panel"><legend>Lente</legend>
          <div className="grid-3">
            <Field label="Tipo de lente" error={errs.tipoLente}>
              <select value={tipoLente} onChange={(e) => setTipoLente(e.target.value)}><option value="">Seleccionar</option>{cat.data?.tiposLente.map((t) => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}</select>
            </Field>
            <fieldset className="multi"><legend>Material (puede elegir más de uno)</legend>
              {cat.data?.materiales.map((m) => (
                <label key={m.codigo} className="check"><input type="checkbox" checked={materiales.includes(m.codigo)} onChange={(e) => setMateriales((l) => e.target.checked ? [...l, m.codigo] : l.filter((x) => x !== m.codigo))} /> {m.nombre}</label>))}
            </fieldset>
            <Field label="Tratamiento (uno solo)">
              <select value={tratamientoId} onChange={(e) => setTratamientoId(e.target.value)}><option value="">Sin tratamiento</option>{cat.data?.tratamientos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select>
            </Field>
          </div>
          {precio && <p className="price-note">Precio estimado del lente: <strong className="num">{money(precio.total)}</strong>
            <span className="muted"> (base {money(precio.base)}, materiales {money(precio.mats)}, tratamiento {money(precio.tr)}). Los precios son provisionales hasta que se confirmen.</span></p>}
          <Field label="Observaciones" hint="Solo letras, con un espacio entre palabras" error={errs.observaciones}><textarea rows={3} value={obs} onChange={(e) => setObs(maskLetras(e.target.value))} maxLength={1000} /></Field>
        </fieldset>

        <fieldset className="panel"><legend>Montura</legend>
          <div className="grid-2">
            <Typeahead label="Buscar tipo de aro" placeholder="Modelo, color o código" fetcher={buscarAros} minChars={1}
              render={(p) => <><strong>{prettyModel(p.modelo)}</strong> <small>{p.codigo}{p.color ? `, ${p.color}` : ""}. Stock: {p.stock}</small></>}
              onSelect={(p) => { setMonturaSel(p); setCodigoAro(p.codigo); }}
              value={monturaSel && <p className="chosen">Elegido: <strong>{prettyModel(monturaSel.modelo)}</strong>{monturaSel.color ? `, ${monturaSel.color}` : ""}</p>} />
            <Field label="Código de aro" error={errs.codigoAro} hint="Puede escribirlo o corregirlo a mano">
              <input value={codigoAro} onChange={(e) => { const v = maskCodigo(e.target.value); setCodigoAro(v); if (monturaSel && v !== monturaSel.codigo) setMonturaSel(null); }} maxLength={30} />
            </Field>
          </div>
        </fieldset>

        <FormMsg msg={msg} errs={errs} />
        <div className="form-a__foot"><Button type="submit" busy={busy}>{editando ? "Guardar cambios" : "Guardar expediente"}</Button><Link className="abtn abtn--ghost" to="/admin/expedientes">Cancelar</Link></div>
      </form>
    </>
  );
}
