import { useState } from "react";
import { api } from "../lib/api.js";
import { useApi } from "../lib/hooks.js";
import { enlaceWhatsApp } from "../lib/whatsapp.js";
import { Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Persona, Skeleton, erroresDe, useToast } from "./ui.jsx";
import { Buscar, useFiltro } from "./Buscar.jsx";

const hora = (iso) => new Date(iso).toLocaleString("es-NI", { dateStyle: "short", timeStyle: "short" });

function Responder({ m, onClose, onSaved }) {
  const toast = useToast();
  const [asunto, setAsunto] = useState(`Respuesta: ${m.asunto}`);
  const [mensaje, setMensaje] = useState(`Hola ${m.nombre.split(" ")[0]}, gracias por escribirnos.\n\n\n\nSaludos,\nÓptica 20/20`);
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState("");
  const base = `Hola ${m.nombre.split(" ")[0]}, gracias por escribirnos.\n\n\n\nSaludos,\nÓptica 20/20`;
  const revisar = () => {
    const e = {};
    if (asunto.trim().length < 3) e.asunto = "Escribe un asunto";
    if (mensaje.trim() === base.trim()) e.mensaje = "Escribe tu respuesta antes de enviar";
    else if (mensaje.trim().length < 10) e.mensaje = "La respuesta es muy corta (mínimo 10 caracteres)";
    setErrs(e); setMsg("");
    return !Object.keys(e).length;
  };
  async function enviar() {
    if (!revisar()) return;
    try { await api(`/admin/consultas/${m.id}/responder`, { method: "POST", body: { asunto, mensaje } }); toast(`Respuesta enviada a ${m.correo}`); onSaved(); }
    catch (x) { setErrs(erroresDe(x)); setMsg(x.message); }
  }
  // Abre Gmail con todo escrito; sirve aunque el envío directo no esté configurado.
  function gmail() {
    if (!revisar()) return;
    window.open(`https://mail.google.com/mail/?view=cm&fs=1&${new URLSearchParams({ to: m.correo, su: asunto, body: mensaje })}`, "_blank", "noopener,noreferrer");
  }
  return (
    <Modal title={`Responder a ${m.nombre}`} onClose={onClose} wide>
      <form className="form-a" onSubmit={(e) => e.preventDefault()} noValidate>
        <blockquote className="msg__cita">{m.mensaje}</blockquote>
        <Field label="Para"><input value={m.correo} readOnly /></Field>
        <Field label="Asunto *" error={errs.asunto}><input value={asunto} maxLength={120} aria-invalid={!!errs.asunto} onChange={(e) => setAsunto(e.target.value)} /></Field>
        <Field label="Respuesta *" error={errs.mensaje} hint={`${mensaje.length} de 3000 caracteres`}><textarea rows={8} maxLength={3000} value={mensaje} aria-invalid={!!errs.mensaje} onChange={(e) => setMensaje(e.target.value)} /></Field>
        {msg && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button onClick={enviar}>Enviar respuesta</Button><Button variant="ghost" onClick={gmail}>Responder desde Gmail</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

export default function Mensajes() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/consultas");
  const [resp, setResp] = useState(null);
  const fil = useFiltro(data, (m) => [m.nombre, m.correo, m.telefono, m.asunto, m.producto, m.mensaje, m.estado]);
  async function marcar(id, estado) { try { await api(`/admin/consultas/${id}`, { method: "PATCH", body: { estado } }); toast("Actualizado correctamente"); reload(); } catch (x) { toast(x.message, "bad"); } }
  return (
    <>
      <PageHead title="Mensajes del sitio" sub="Consultas enviadas desde el formulario de contacto público." />
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data?.length > 0 && <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /></div>}
      {data && (data.length === 0 ? <Empty title="No hay mensajes" /> : fil.visibles.length === 0 ? <Empty title="Ningún mensaje coincide" /> : <ul className="msgs">{fil.visibles.map((m) => {
        const wa = enlaceWhatsApp(m.telefono, `Hola, ${m.nombre}. Le saludamos de Óptica 2020 por su mensaje.\n\n`);
        return (
          <li key={m.id} className="msg panel">
            <header><Persona nombre={m.nombre} sub={[m.correo, m.telefono].filter(Boolean).join(" · ")} /><EstadoBadge estado={m.estado} /><time className="muted">{hora(m.creadoEn)}</time></header>
            <p className="msg__asunto">{m.asunto}{m.producto ? ` · ${m.producto}` : ""}</p>
            <p>{m.mensaje}</p>
            {m.respuesta && <blockquote className="msg__cita"><small>Respondido el {hora(m.respondidoEn)}</small>{m.respuesta}</blockquote>}
            <div className="actions-a">
              {m.correo && <Button onClick={() => setResp(m)}>{m.respuesta ? "Responder otra vez" : "Responder"}</Button>}
              {wa && <a className="abtn abtn--ghost" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
              {m.estado === "nueva" && <Button variant="ghost" onClick={() => marcar(m.id, "atendida")}>Marcar atendido</Button>}
              <Button variant="ghost" onClick={() => marcar(m.id, "archivada")}>Archivar</Button>
            </div>
          </li>);
      })}</ul>)}
      {resp && <Responder m={resp} onClose={() => setResp(null)} onSaved={() => { setResp(null); reload(); }} />}
    </>
  );
}
