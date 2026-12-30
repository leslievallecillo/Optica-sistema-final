import { useState } from "react";
import { api } from "../lib/api.js";
import { errSolucion, maskTexto } from "../lib/validar.js";
import { Button, Field, Modal, useToast } from "./ui.jsx";

export const RECLAMO = { pendiente: "Pendiente", en_proceso: "En proceso", resuelto: "Resuelto", rechazado: "Rechazado" };
const CIERRA = ["resuelto", "rechazado"];

// Estado del reclamo y la solución que dio la óptica. No se puede cerrar sin explicar qué se hizo.
function Atender({ reclamo, estado: inicial, onClose, onSaved }) {
  const toast = useToast();
  const [estado, setEstado] = useState(inicial); const [solucion, setSolucion] = useState(reclamo.solucion ?? "");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function guardar(e) {
    e.preventDefault();
    const mal = CIERRA.includes(estado) || solucion.trim() ? errSolucion(solucion) : "";
    setErr(mal);
    if (mal) return;
    setBusy(true);
    try { await api(`/admin/entregas/reclamos/${reclamo.id}`, { method: "PATCH", body: { estado, solucion: solucion.trim() } }); toast("Reclamo actualizado correctamente"); onSaved(); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <Modal title="Atender reclamo" onClose={onClose}>
      <form className="form-a" onSubmit={guardar} noValidate>
        <p className="muted">{reclamo.motivo}</p>
        <Field label="Estado"><select value={estado} onChange={(e) => setEstado(e.target.value)}>{Object.entries(RECLAMO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label={`Solución dada por la óptica${CIERRA.includes(estado) ? " *" : ""}`} error={err} hint={`${solucion.length}/500`}>
          <textarea rows={4} value={solucion} maxLength={500} placeholder="Ej.: Se cambió la plaqueta nasal y se ajustaron las varillas" onChange={(e) => { setSolucion(maskTexto(e.target.value)); setErr(""); }} />
        </Field>
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

// Celda de la tabla: solución registrada, estado y botón para atender.
export default function CambioReclamo({ reclamo, onSaved }) {
  const [abrir, setAbrir] = useState(null);
  return (
    <>
      <td>{reclamo.solucion || <span className="muted">Sin solución todavía</span>}</td>
      <td><div className="cambio-reclamo">
        <select aria-label="Estado del reclamo" value={reclamo.estado} onChange={(e) => setAbrir(e.target.value)}>{Object.entries(RECLAMO).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <Button variant="ghost" onClick={() => setAbrir(reclamo.estado)}>{reclamo.solucion ? "Editar solución" : "Registrar solución"}</Button>
      </div>
      {abrir && <Atender reclamo={reclamo} estado={abrir} onClose={() => setAbrir(null)} onSaved={() => { setAbrir(null); onSaved(); }} />}
      </td>
    </>
  );
}
