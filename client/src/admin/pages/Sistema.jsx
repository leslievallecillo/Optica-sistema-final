import { useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useDebounced, useTitle } from "../../lib/hooks.js";
import { fmtDate } from "../../lib/format.js";
import { Badge, Button, Empty, ErrorBox, Field, Modal, PageHead, Pagination, Skeleton, erroresDe, useToast, Campo, KpiIcon, Persona } from "../ui.jsx";
import { maskLetras, maskCorreo, errNombre, errCorreo } from "../../lib/validar.js";
import { Buscar, useFiltro } from "../Buscar.jsx";
import Mensajes from "../Mensajes.jsx";
import { confirmar } from "../Alertas.jsx";
import { Acciones, useAccion } from "../Acciones.jsx";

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
    try { await api(usuario ? `/admin/usuarios/${usuario.id}` : "/admin/usuarios", { method: usuario ? "PUT" : "POST", body: d }); toast(usuario ? "Usuario actualizado correctamente" : "Usuario registrado correctamente"); onSaved(); }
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
  const fil = useFiltro(data, (u) => [`${u.nombres} ${u.apellidos}`, u.email, ROLES.find((r) => r[0] === u.rol)?.[1], u.activo ? "Activo" : "Inactivo"]);
  const accion = useAccion(reload);
  const activar = (u, activo) => accion(`/admin/usuarios/${u.id}`, { metodo: "PUT", cuerpo: { nombres: u.nombres, apellidos: u.apellidos, email: u.email, rol: u.rol, activo },
    ...(!activo && { pregunta: `¿Anular a ${u.nombres} ${u.apellidos}? No podrá entrar al sistema.` }), hecho: activo ? "Usuario activado" : "Usuario anulado" });
  return (
    <>
      <PageHead title="Usuarios" sub="Quién puede entrar al sistema y qué puede hacer."><Button onClick={() => setVista({})}>Nuevo usuario</Button></PageHead>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && <Skeleton />}
      {data && <dl className="kpis kpis--3">
        <div><dt><KpiIcon name="users" />Usuarios</dt><dd className="num">{data.length}</dd></div>
        <div><dt><KpiIcon name="eye" />Activos</dt><dd className="num">{data.filter((u) => u.activo).length}</dd></div>
        <div><dt><KpiIcon name="shield" />Administradores</dt><dd className="num">{data.filter((u) => u.rol === "administrador").length}</dd></div>
      </dl>}
      {data && <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /></div>}
      {data && <div className="scroll-x"><table className="table"><thead><tr><th>Usuario</th><th>Rol</th><th>Último acceso</th><th>Estado</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
        <tbody>{fil.visibles.map((u) => <tr key={u.id}><td><Persona nombre={`${u.nombres} ${u.apellidos}`} sub={u.email} foto={u.avatarUrl} /></td><td><Badge tone="info">{ROLES.find((r) => r[0] === u.rol)?.[1]}</Badge></td><td>{u.ultimoAcceso ? hora(u.ultimoAcceso) : "Nunca"}</td>
          <td>{u.activo ? <Badge tone="ok">Activo</Badge> : <Badge tone="bad">Inactivo</Badge>}</td><td className="acts"><Acciones anulado={!u.activo} onEditar={() => setVista({ u })} onAnular={() => activar(u, false)} onActivar={() => activar(u, true)} /></td></tr>)}</tbody></table></div>}
      {vista && <FormUsuario usuario={vista.u} onClose={() => setVista(null)} onSaved={() => { setVista(null); reload(); }} />}
    </>
  );
}

function Sesiones() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/sesiones");
  const fil = useFiltro(data, (x) => [x.usuario, x.rol, x.ip, hora(x.creadaEn)]);
  async function cerrar(x) {
    if (!(await confirmar(`¿Cerrar la sesión de ${x.usuario}? Tendrá que iniciar sesión otra vez.`))) return;
    try { await api(`/admin/sesiones/${x.id}/cerrar`, { method: "POST" }); toast("Sesión cerrada correctamente"); reload(); } catch (e) { toast(e.message, "bad"); }
  }
  return (
    <>
      <PageHead title="Sesiones activas" sub="Quién tiene el sistema abierto ahora. Puedes cerrar una sesión si lo necesitas." />
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data?.length > 0 && <div className="toolbar"><Buscar value={fil.texto} onChange={fil.setTexto} sugerencias={fil.sugerencias} /></div>}
      {data && (data.length === 0 ? <Empty title="No hay sesiones activas" /> : <div className="scroll-x"><table className="table"><thead><tr><th>Usuario</th><th>Inicio</th><th>Vence</th><th>IP</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
        <tbody>{fil.visibles.map((x) => <tr key={x.id}><td>{x.usuario}<small className="sub">{x.rol}</small></td><td>{hora(x.creadaEn)}</td><td>{hora(x.expiraEn)}</td><td className="num">{x.ip ?? ""}</td>
          <td>{x.esMia ? <Badge tone="ok">Esta sesión</Badge> : <Button variant="ghost" onClick={() => cerrar(x)}>Cerrar sesión</Button>}</td></tr>)}</tbody></table></div>)}
    </>
  );
}

const texto = (v) => (v == null || v === "" ? "vacío" : typeof v === "boolean" ? (v ? "sí" : "no") : typeof v === "object" ? JSON.stringify(v) : String(v));
const nombreDe = (k) => k.replace(/_/g, " ");
function Cambios({ antes, despues }) {
  const claves = Object.keys(despues ?? antes ?? {}).filter((k) => k !== "id" && ((antes && despues) || ![null, ""].includes((despues ?? antes)[k])));
  if (!claves.length) return null;
  return (
    <details><summary>Ver datos ({claves.length})</summary>
      <ul className="cambios">{claves.map((k) => <li key={k}><strong>{nombreDe(k)}:</strong> {antes && despues ? `${texto(antes[k])} pasó a ${texto(despues[k])}` : texto((despues ?? antes)[k])}</li>)}</ul>
    </details>
  );
}

function Auditoria() {
  const [f, setF] = useState({ accion: "", entidad: "", usuarioId: "", desde: "", hasta: "" });
  const [page, setPage] = useState(1);
  const [texto, setTexto] = useState(""); const q = useDebounced(texto);
  const { data, meta, error, loading, reload } = useApi(`/admin/auditoria?${new URLSearchParams({ ...f, q, page })}`);
  const [op, setOp] = useState({ acciones: [], entidades: [], usuarios: [] });
  useEffect(() => { if (meta) setOp({ acciones: meta.acciones, entidades: meta.entidades, usuarios: meta.usuarios ?? [] }); }, [meta]);
  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPage(1); };
  return (
    <>
      <PageHead title="Auditoría" sub="Registro de lo que hace cada usuario en el sistema. No se puede modificar ni borrar." />
      <div className="toolbar">
        <Buscar value={texto} onChange={(v) => { setTexto(v); setPage(1); }} sugerencias={[...op.usuarios.map((u) => u.nombre), ...op.acciones, ...op.entidades]} />
        <Field label="Usuario"><select value={f.usuarioId} onChange={set("usuarioId")}><option value="">Todos</option>{op.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></Field>
        <Field label="Acción"><select value={f.accion} onChange={set("accion")}><option value="">Todas</option>{op.acciones.map((a) => <option key={a} value={a}>{nombreDe(a)}</option>)}</select></Field>
        <Field label="Módulo"><select value={f.entidad} onChange={set("entidad")}><option value="">Todos</option>{op.entidades.map((a) => <option key={a} value={a}>{nombreDe(a)}</option>)}</select></Field>
        <Field label="Desde"><input type="date" value={f.desde} max={f.hasta || undefined} onChange={set("desde")} /></Field>
        <Field label="Hasta"><input type="date" value={f.hasta} min={f.desde || undefined} onChange={set("hasta")} /></Field>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}{loading && !data && <Skeleton />}
      {data && (data.length === 0 ? <Empty title="Sin registros con esos filtros" /> : <div className="scroll-x"><table className="table"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Módulo</th><th>Cambios</th><th>IP</th></tr></thead>
        <tbody>{data.map((a) => <tr key={a.id}><td>{hora(a.creadoEn)}</td><td>{a.usuario ?? "Sin usuario"}</td><td>{nombreDe(a.accion)}</td><td>{a.entidad ? nombreDe(a.entidad) : ""}{a.entidadId ? ` #${a.entidadId}` : ""}</td><td><Cambios antes={a.antes} despues={a.despues} /></td><td className="num">{a.ip ?? ""}</td></tr>)}</tbody></table></div>)}
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}

export default function Sistema({ vista }) {
  useTitle({ usuarios: "Usuarios", sesiones: "Sesiones activas", auditoria: "Auditoría", consultas: "Mensajes" }[vista]);
  return vista === "usuarios" ? <Usuarios /> : vista === "sesiones" ? <Sesiones /> : vista === "auditoria" ? <Auditoria /> : <Mensajes />;
}
