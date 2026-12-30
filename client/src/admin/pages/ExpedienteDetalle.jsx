import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate, prettyModel } from "../../lib/format.js";
import { Button, ErrorBox, EstadoBadge, PageHead, Skeleton, useToast } from "../ui.jsx";
import { confirmar } from "../Alertas.jsx";

const CAMPOS = [["esf", "ESF"], ["cil", "CIL"], ["eje", "EJE"], ["add", "ADD"], ["prisma", "PRISMA"], ["av", "AV"], ["dp", "DP"], ["alt", "ALT"]];

import { avisoVendido } from "../Acciones.jsx";

export default function ExpedienteDetalle() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast();
  const { data: e, error, loading } = useApi(`/admin/expedientes/${id}`);
  useTitle(e?.numero ?? "Expediente");
  if (loading) return <Skeleton />;
  if (error) return <ErrorBox error={error} />;
  async function anular() {
    if (!(await confirmar(e.estado === "vendido" ? avisoVendido("anular", e.numero) : `¿Anular el expediente ${e.numero}?`))) return;
    try { await api(`/admin/expedientes/${id}`, { method: "DELETE" }); toast("Expediente anulado correctamente"); nav("/admin/expedientes"); } catch (x) { toast(x.message, "bad"); }
  }
  const v = (x) => (x == null || x === "" ? "" : x);
  return (
    <>
      <PageHead title={e.numero} sub={`Examen del ${fmtDate(e.fechaExamen)}`}>
        <EstadoBadge estado={e.estado} />
        {e.estado === "anulado" && <Button variant="success-soft" onClick={async () => { try { await api(`/admin/expedientes/${id}/activar`, { method: "POST", body: {} }); toast("Expediente activado"); nav("/admin/expedientes"); } catch (x) { toast(x.message, "bad"); } }}>Activar</Button>}
        {e.estado === "abierto" && <Link className="abtn abtn--primary" to={`/admin/ventas/nueva?clienteId=${e.clienteId}&expedienteId=${e.id}`}>Vender</Link>}
        {e.estado !== "anulado" && <>
          <Button variant="ghost" onClick={async () => { if (e.estado !== "vendido" || await confirmar(avisoVendido("editar", e.numero))) nav(`/admin/expedientes/${e.id}/editar`); }}>Editar</Button>
          <Button variant="danger-soft" onClick={anular}>Anular</Button>
        </>}
      </PageHead>
      <div className="cols-2">
        <section className="panel"><h2>Cliente y beneficiario</h2>
          <dl className="facts-a">
            <div><dt>Cliente</dt><dd><Link to={`/admin/clientes`}>{e.cliente}</Link></dd></div>
            <div><dt>Cédula</dt><dd>{e.clienteCedula ?? "Sin registrar"}</dd></div>
            <div><dt>Teléfono</dt><dd>{e.clienteTelefono ?? "Sin registrar"}</dd></div>
            <div><dt>Dirección</dt><dd>{e.clienteDireccion ?? "Sin registrar"}</dd></div>
            <div><dt>Beneficiario</dt><dd>{e.beneficiario}{e.parentesco ? ` (${e.parentesco})` : ""}</dd></div>
            <div><dt>Renovación</dt><dd>{fmtDate(e.renovarEn)}</dd></div>
          </dl>
        </section>
        <section className="panel"><h2>Lente y montura</h2>
          <dl className="facts-a">
            <div><dt>Tipo de lente</dt><dd>{e.tipoLenteNombre ?? "Sin definir"}</dd></div>
            <div><dt>Material</dt><dd>{e.materiales.join(", ") || "Sin definir"}</dd></div>
            <div><dt>Tratamiento</dt><dd>{e.tratamiento ?? "Sin tratamiento"}</dd></div>
            <div><dt>Montura</dt><dd>{e.monturaModelo ? `${prettyModel(e.monturaModelo)}${e.monturaColor ? `, ${e.monturaColor}` : ""} ` : ""}{e.codigoAro ? `(${e.codigoAro})` : e.monturaModelo ? "" : "Sin definir"}</dd></div>
            {e.observaciones && <div><dt>Observaciones</dt><dd>{e.observaciones}</dd></div>}
          </dl>
        </section>
      </div>
      <section className="panel"><h2>Cuadro de refracción</h2>
        <div className="scroll-x"><table className="table table--refrac"><thead><tr><th><span className="visually-hidden">Ojo</span></th>{CAMPOS.map(([k, l]) => <th key={k} className="r">{l}</th>)}</tr></thead>
          <tbody>{[["OD", e.od], ["OI", e.oi]].map(([l, o]) => <tr key={l}><th scope="row">{l}</th>{CAMPOS.map(([k]) => <td key={k} className="r num">{v(o[k])}</td>)}</tr>)}</tbody></table></div>
      </section>
    </>
  );
}
