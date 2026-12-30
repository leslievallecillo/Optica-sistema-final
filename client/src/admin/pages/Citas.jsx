import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDateLong, todayISO } from "../../lib/format.js";
import { Button, Empty, ErrorBox, Field, Modal, PageHead, Skeleton, Typeahead, useToast } from "../ui.jsx";
import { maskTexto } from "../../lib/validar.js";
import { Buscar, useFiltro } from "../Buscar.jsx";
import { confirmar } from "../Alertas.jsx";
import { enlaceWhatsApp } from "../../lib/whatsapp.js";
import { Acciones, useAccion } from "../Acciones.jsx";
import { msgCita } from "../mensajes.js";
import { useNegocio } from "../../lib/store.js";

function NuevaCita({ profesionales, cita, onClose, onSaved }) {   // con cita se edita
  const toast = useToast();
  const [cliente, setCliente] = useState(cita ? { nombre: cita.cliente } : null);
  const [prof, setProf] = useState(String(profesionales.find((p) => p.nombre === cita?.profesional)?.id ?? profesionales[0]?.id ?? ""));
  const [fecha, setFecha] = useState(cita ? String(cita.fecha).slice(0, 10) : todayISO());
  const [hora, setHora] = useState("");
  const [motivo, setMotivo] = useState(cita?.motivo ?? "Examen visual");
  const [nota, setNota] = useState(cita?.nota ?? "");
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
    if (!hora && !cita) return setMsg("Elige un turno");
    setBusy(true);
    try {
      const datos = { profesionalId: Number(prof), motivo, nota };
      if (cita) await api(`/admin/citas/${cita.id}`, { method: "PATCH", body: { ...datos, ...(hora && { fecha, hora }) } });
      else await api("/admin/citas", { method: "POST", body: { ...datos, clienteId: cliente.id, fecha, hora } });
      toast(cita ? "Cita actualizada correctamente" : "Cita registrada correctamente"); onSaved();
    }
    catch (x) { setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title={cita ? "Editar cita" : "Nueva cita"} onClose={onClose}>
      <form className="form-a" onSubmit={guardar}>
        {cita ? <p className="chosen">Cliente: <strong>{cita.cliente}</strong>. Cita actual: {cita.hora}. Elige otro turno solo si cambia la hora.</p> : <Typeahead label="Cliente" placeholder="Nombre, cédula o teléfono" fetcher={buscar} render={(c) => <><strong>{c.nombre}</strong> <small>{c.documento ?? ""} {c.telefono ?? ""}</small></>}
          onSelect={setCliente} value={cliente && <p className="chosen">Cliente: <strong>{cliente.nombre}</strong></p>} />}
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
        <div className="form-a__foot"><Button type="submit" busy={busy}>{cita ? "Guardar" : "Agendar"}</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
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
    if (estado === "cancelada" && !(await confirmar("¿Cancelar esta cita? El turno quedará libre."))) return;
    try { await api(`/admin/citas/${id}`, { method: "PATCH", body: { estado } }); toast(estado === "cancelada" ? "Cita anulada correctamente" : "Cita actualizada correctamente"); reload(); } catch (x) { toast(x.message, "bad"); }
  }
  const accion = useAccion(reload);
  const negocio = useNegocio()?.business_name;
  const [editada, setEditada] = useState(null);
  const fil = useFiltro(data, (c) => [c.cliente, c.telefono, c.motivo, c.profesional, c.estado, c.hora]);
  const dias = Object.entries(fil.visibles.reduce((m, c) => ((m[c.fecha] ??= []).push(c), m), {}));
  return (
    <>
      <PageHead title="Citas" sub={cat.data?.config.horario}><Button onClick={() => setNueva(true)} disabled={!profs.data?.length}>Nueva cita</Button></PageHead>
      <div className="toolbar">
        <Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} />
        <Field label="Desde"><input type="date" value={desde} onChange={(e) => setDesde(e.target.value || todayISO())} /></Field>
        <Field label="Profesional"><select value={prof} onChange={(e) => setProf(e.target.value)}><option value="">Todos</option>{profs.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Skeleton />}
      {data && dias.length === 0 && <Empty title="No hay citas en este período"><Button onClick={() => setNueva(true)}>Agendar una cita</Button></Empty>}
      {dias.map(([fecha, lista]) => (
        <section key={fecha} className="day"><h2 className="day__title">{fmtDateLong(fecha)}</h2>
          <div className="scroll-x">
          <table className="table"><thead><tr><th>Hora</th><th>Cliente</th><th>Motivo</th><th>Atiende</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
            <tbody>{lista.map((c) => (
              <tr key={c.id}><td className="num">{c.hora}</td><td>{c.cliente}{c.telefono && <small className="sub">{c.telefono}</small>}</td><td>{c.motivo}</td><td>{c.profesional}</td><td><select aria-label={`Estado de la cita de ${c.cliente}`} value={c.estado} onChange={(e) => cambiar(c.id, e.target.value)}>
                  {[["programada", "Programada"], ["confirmada", "Confirmada"], ["atendida", "Atendida"], ["cancelada", "Cancelada"], ["no_asistio", "No asistió"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                <td className="acts">
                  {["programada", "confirmada"].includes(c.estado) && enlaceWhatsApp(c.telefono, "x") && <a className="abtn abtn--ghost" target="_blank" rel="noopener noreferrer"
                    href={enlaceWhatsApp(c.telefono, msgCita({ ...c, fecha }, negocio))}>WhatsApp</a>}
                  {["cancelada", "programada", "confirmada"].includes(c.estado) && <Acciones anulado={c.estado === "cancelada"} onEditar={() => setEditada(c)} onAnular={() => cambiar(c.id, "cancelada")}
                  onActivar={() => accion(`/admin/citas/${c.id}`, { metodo: "PATCH", cuerpo: { estado: "programada" }, hecho: "Cita activada" })} />}</td></tr>))}</tbody></table>
          </div>
        </section>))}
      {editada && profs.data && <NuevaCita cita={editada} profesionales={profs.data} onClose={() => setEditada(null)} onSaved={() => { setEditada(null); reload(); }} />}
      {nueva && profs.data && <NuevaCita profesionales={profs.data} onClose={() => setNueva(false)} onSaved={() => { setNueva(false); reload(); }} />}
    </>
  );
}
