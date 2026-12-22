import { useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { fmtDate } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, EstadoBadge, Field, Modal, PageHead, Pagination, Skeleton, erroresDe, useToast, Campo } from "../ui.jsx";
import { maskLetras, maskCorreo, errNombre, errCorreo } from "../../lib/validar.js";

const ROLES = [["administrador", "Administrador"], ["gerente", "Gerente"], ["optometrista", "Optometrista"], ["vendedor", "Vendedor"]];
const hora = (iso) => new Date(iso).toLocaleString("es-NI", { dateStyle: "short", timeStyle: "short" });

function FormUsuario({ usuario, onClose, onSaved }) {
  const toast = useToast();
  const [d, setD] = useState({ nombres: "", apellidos: "", email: "", rol: "vendedor", activo: true, password: "", ...usuario });
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const setV = (k) => (v) => setD((s) => ({ ...s, [k]: v }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try { await api(usuario ? `/admin/usuarios/${usuario.id}` : "/admin/usuarios", { method: usuario ? "PUT" : "POST", body: d }); toast("Usuario guardado"); onSaved(); }
    catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title={usuario ? "Editar usuario" : "Nuevo usuario"} onClose={onClose}>
      <form className="form-a" onSubmit={guardar}>
        <div className="grid-2"><Campo label="Nombres" required value={d.nombres} onChange={setV("nombres")} mask={maskLetras} check={(v) => errNombre(v, 1)} error={errs.nombres} maxLength={60} /><Campo label="Apellidos" required value={d.apellidos} onChange={setV("apellidos")} mask={maskLetras} check={(v) => errNombre(v, 1)} error={errs.apellidos} maxLength={60} /></div>
        <Campo label="Correo" required type="email" value={d.email} onChange={setV("email")} mask={maskCorreo} check={errCorreo} error={errs.email} maxLength={120} />
        <Field label="Rol"><select value={d.rol} onChange={set("rol")}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label={usuario ? "Nueva contraseña (opcional)" : "Contraseña inicial"} error={errs.password} hint="Mínimo 10 caracteres, letras y números. Deberá cambiarla al entrar.">
          <input type="password" autoComplete="new-password" value={d.password} onChange={set("password")} required={!usuario} /></Field>
        {usuario && <label className="check"><input type="checkbox" checked={d.activo} onChange={set("activo")} /> Usuario activo</label>}
        {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
        <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar</Button><Button variant="ghost" onClick={onClose}>Cancelar</Button></div>
      </form>
    </Modal>
  );
}

function Usuarios() {
  const { data, error, loading, reload } = useApi("/admin/usuarios");
  const [vista, setVista] = useState(null);
  return (
    <>
      <PageHead title="Usuarios" sub="Quién puede entrar al sistema y qué puede hacer."><Button onClick={() => setVista({})}>Nuevo usuario</Button></PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && <Skeleton />}
      {data && <table className="table"><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Último acceso</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
        <tbody>{data.map((u) => <tr key={u.id}><td>{u.nombres} {u.apellidos}</td><td>{u.email}</td><td>{ROLES.find((r) => r[0] === u.rol)?.[1]}</td><td>{u.ultimoAcceso ? hora(u.ultimoAcceso) : "Nunca"}</td>
          <td>{u.activo ? <Badge tone="ok">Activo</Badge> : <Badge tone="bad">Inactivo</Badge>}</td><td><Button variant="ghost" onClick={() => setVista({ u })}>Editar</Button></td></tr>)}</tbody></table>}
      {vista && <FormUsuario usuario={vista.u} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); }} />}
    </>
  );
}

function Sesiones() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/sesiones");
  async function cerrar(x) {
    if (!window.confirm(`¿Cerrar la sesión de ${x.usuario}? Tendrá que iniciar sesión otra vez.`)) return;
    try { await api(`/admin/sesiones/${x.id}/cerrar`, { method: "POST" }); toast("Sesión cerrada"); reload(); } catch (e) { toast(e.message, "bad"); }
  }
  return (
    <>
      <PageHead title="Sesiones activas" sub="Quién tiene el sistema abierto ahora. Puedes cerrar una sesión si lo necesitas." />
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay sesiones activas" /> : <div className="scroll-x"><table className="table"><thead><tr><th>Usuario</th><th>Inicio</th><th>Vence</th><th>IP</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
        <tbody>{data.map((x) => <tr key={x.id}><td>{x.usuario}<small className="sub">{x.rol}</small></td><td>{hora(x.creadaEn)}</td><td>{hora(x.expiraEn)}</td><td className="num">{x.ip ?? ""}</td>
          <td>{x.esMia ? <Badge tone="ok">Esta sesión</Badge> : <Button variant="ghost" onClick={() => cerrar(x)}>Cerrar sesión</Button>}</td></tr>)}</tbody></table></div>)}
    </>
  );
}

function Auditoria() {
  const [page, setPage] = useState(1);
  const { data, meta, error, loading, reload } = useApi(`/admin/auditoria?page=${page}`);
  return (
    <>
      <PageHead title="Auditoría" sub="Registro de lo que hace cada usuario en el sistema." />
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="Sin registros" /> : <div className="scroll-x"><table className="table"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Sobre</th><th>IP</th></tr></thead>
        <tbody>{data.map((a) => <tr key={a.id}><td>{hora(a.creadoEn)}</td><td>{a.usuario ?? "Sistema"}</td><td>{a.accion}</td><td>{a.entidad}{a.entidadId ? ` #${a.entidadId}` : ""}</td><td className="num">{a.ip ?? ""}</td></tr>)}</tbody></table></div>)}
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}

function Consultas() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/consultas");
  async function marcar(id, estado) { try { await api(`/admin/consultas/${id}`, { method: "PATCH", body: { estado } }); reload(); } catch (x) { toast(x.message, "bad"); } }
  return (
    <>
      <PageHead title="Mensajes del sitio" sub="Consultas enviadas desde el formulario de contacto público." />
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="No hay mensajes" /> : <ul className="msgs">{data.map((m) => (
        <li key={m.id} className="msg panel">
          <header><strong>{m.nombre}</strong> <EstadoBadge estado={m.estado} /><span className="muted">{hora(m.creadoEn)}</span></header>
          <p className="sub">{m.correo}{m.telefono ? `, ${m.telefono}` : ""}{m.producto ? `. Sobre: ${m.producto}` : ""}</p>
          {m.asunto && <p><strong>{m.asunto}</strong></p>}<p>{m.mensaje}</p>
          <div className="actions-a">{m.estado === "nueva" && <Button variant="ghost" onClick={() => marcar(m.id, "atendida")}>Marcar atendido</Button>}<Button variant="ghost" onClick={() => marcar(m.id, "archivada")}>Archivar</Button></div>
        </li>))}</ul>)}
    </>
  );
}

export default function Sistema({ vista }) {
  useTitle({ usuarios: "Usuarios", sesiones: "Sesiones activas", auditoria: "Auditoría", consultas: "Mensajes" }[vista]);
  return vista === "usuarios" ? <Usuarios /> : vista === "sesiones" ? <Sesiones /> : vista === "auditoria" ? <Auditoria /> : <Consultas />;
}
