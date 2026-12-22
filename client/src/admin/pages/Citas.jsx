import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDateLong, todayISO } from "../../lib/format.js";
import { Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Skeleton, Typeahead, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";

function NuevaCita({ profesionales, onClose, onSaved }) {
  const toast = useToast();
  const [cliente, setCliente] = useState(null);
  const [prof, setProf] = useState(String(profesionales[0]?.id ?? ""));
  const [fecha, setFecha] = useState(todayISO());
  const [hora, setHora] = useState("");
  const [motivo, setMotivo] = useState("Examen visual");
  const [nota, setNota] = useState("");
  const [turnos, setTurnos] = useState(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const buscar = useCallback((q) => api(`/admin/clientes/buscar?q=${encodeURIComponent(q)}`).then((r) => r.data), []);
  useEffect(() => {
    if (!prof || !fecha) return;
    setHora(""); setTurnos(null);
    api(`/admin/citas/disponibilidad?fecha=${fecha}&profesionalId=${prof}`).then((r) => setTurnos(r.data)).catch(() => setTurnos([]));
  }, [prof, fecha]);
  async function guardar(e) {
    e.preventDefault(); setMsg("");
    if (!cliente) return setMsg("Elige al cliente");
    if (!hora) return setMsg("Elige un turno");
    setBusy(true);
    try { await api("/admin/citas", { method: "POST", body: { clienteId: cliente.id, profesionalId: Number(prof), fecha, hora, motivo, nota } }); toast("Cita agendada"); onSaved(); }
    catch (x) { setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title="Nueva cita" onClose={onClose}>
      <form className="form-a" onSubmit={guardar}>
        <Typeahead label="Cliente" placeholder="Nombre, cédula o teléfono" fetcher={buscar} render={(c) => <><strong>{c.nombre}</strong> <small>{c.documento ?? ""} {c.telefono ?? ""}</small></>}
          onSelect={setCliente} value={cliente && <p className="chosen">Cliente: <strong>{cliente.nombre}</strong></p>} />
        <div className="grid-2">
          <Field label="Atiende"><select value={prof} onChange={(e) => setProf(e.target.value)}>{profesionales.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
          <Field label="Fecha"><input type="date" value={fecha} min={todayISO()} onChange={(e) => setFecha(e.target.value)} /></Field>
        </div>
        <fieldset className="turnos"><legend>Turno disponible</legend>
          {turnos === null && <p className="muted">Buscando turnos…</p>}
          {turnos?.length === 0 && <p className="muted">No hay turnos ese día (domingo o fecha pasada).</p>}
          {turnos?.map((t) => <button type="button" key={t.hora} disabled={!t.libre} aria-pressed={hora === t.hora} onClick={() => setHora(t.hora)} className="turno">{t.hora}</button>)}
        </fieldset>
        <Field label="Motivo"><input value={motivo} onChange={(e) => setMotivo(maskTexto(e.target.value))} maxLength={120} /></Field>
        <Field label="Nota (opcional)"><input value={nota} onChange={(e) => setNota(maskTexto(e.target.value))} maxLength={300} /></Field>
        {msg && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button type="submit" busy={busy}>Agendar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

export default function Citas() {
  useTitle("Citas");
  const toast = useToast();
  const [desde, setDesde] = useState(todayISO());
  const [prof, setProf] = useState("");
  const [nueva, setNueva] = useState(false);
  const profs = useApi("/admin/citas/profesionales");
  const { data, error, loading, reload } = useApi(`/admin/citas?desde=${desde}${prof ? `&profesionalId=${prof}` : ""}`);
  const cat = useApi("/admin/catalogos");
  async function cambiar(id, estado) {
    try { await api(`/admin/citas/${id}`, { method: "PATCH", body: { estado } }); reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const dias = Object.entries((data ?? []).reduce((m, c) => ((m[c.fecha] ??= []).push(c), m), {}));
  return (
    <>
      <PageHead title="Citas" sub={cat.data?.config.horario}><Button onClick={() => setNueva(true)} disabled={!profs.data?.length}>Nueva cita</Button></PageHead>
      <div className="toolbar">
        <Field label="Desde"><input type="date" value={desde} onChange={(e) => setDesde(e.target.value || todayISO())} /></Field>
        <Field label="Profesional"><select value={prof} onChange={(e) => setProf(e.target.value)}><option value="">Todos</option>{profs.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && dias.length === 0 && <Empty title="No hay citas en este período"><Button onClick={() => setNueva(true)}>Agendar una cita</Button></Empty>}
      {dias.map(([fecha, lista]) => (
        <section key={fecha} className="day"><h2 className="day__title">{fmtDateLong(fecha)}</h2>
          <table className="table"><thead><tr><th>Hora</th><th>Cliente</th><th>Motivo</th><th>Atiende</th><th>Estado</th><th><span className="visually-hidden">Cambiar estado</span></th></tr></thead>
            <tbody>{lista.map((c) => (
              <tr key={c.id}><td className="num">{c.hora}</td><td>{c.cliente}{c.telefono && <small className="sub">{c.telefono}</small>}</td><td>{c.motivo}</td><td>{c.profesional}</td><td><EstadoBadge estado={c.estado} /></td>
                <td><select aria-label={`Estado de la cita de ${c.cliente}`} value={c.estado} onChange={(e) => cambiar(c.id, e.target.value)}>
                  {[["programada", "Programada"], ["confirmada", "Confirmada"], ["atendida", "Atendida"], ["cancelada", "Cancelada"], ["no_asistio", "No asistió"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td></tr>))}</tbody></table>
        </section>))}
      {nueva && profs.data && <NuevaCita profesionales={profs.data} onClose={() => setNueva(false)} onSaved={() => { setNueva(false); reload(); }} />}
    </>
  );
}
