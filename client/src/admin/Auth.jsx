import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Button, Field, Modal, erroresDe } from "./ui.jsx";
import Logo from "../components/Logo.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);   // undefined = comprobando, null = sin sesión
  useEffect(() => { api("/auth/me").then((r) => setUser(r.data)).catch(() => setUser(null)); }, []);
  useEffect(() => { const f = () => setUser(null); window.addEventListener("optica:sesion-expirada", f); return () => window.removeEventListener("optica:sesion-expirada", f); }, []);
  const login = useCallback(async (email, password) => { const r = await api("/auth/login", { method: "POST", body: { email, password } }); setUser(r.data); }, []);
  const logout = useCallback(async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); setUser(null); }, []);
  const tiene = useCallback((m) => !!user?.modulos.includes(m), [user]);
  return <AuthCtx.Provider value={{ user, setUser, login, logout, tiene }}>{children}</AuthCtx.Provider>;
}

function Marco({ children }) {
  return (
    <main className="login">
      <ThemeToggle className="login__theme" />
      <div className="login__card">
        <Logo className="login__logo" size={96} />
        {children}
      </div>
    </main>
  );
}

export function Login() {
  const { login } = useAuth();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    try { await login(f.get("email"), f.get("password")); } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <Marco>
      <form className="login__form" onSubmit={submit}>
        <h1>Iniciar sesión</h1>
        <p className="muted">Sistema de gestión de Óptica 2020</p>
        <Field label="Correo"><input name="email" type="email" autoComplete="username" required autoFocus /></Field>
        <Field label="Contraseña"><input name="password" type="password" autoComplete="current-password" required /></Field>
        {err && <p className="field__error" role="alert">{err}</p>}
        <Button type="submit" busy={busy} className="wide">Entrar</Button>
        <Link to="/admin/recuperar" className="login__alt">¿Olvidaste tu contraseña?</Link>
      </form>
    </Marco>
  );
}

// Pide el enlace de recuperación por correo.
export function Recuperar() {
  const [hecho, setHecho] = useState(false); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(""); setBusy(true);
    try { await api("/auth/recuperar", { method: "POST", body: { email: new FormData(e.currentTarget).get("email") } }); setHecho(true); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <Marco>
      {hecho ? (
        <div className="login__form"><h1>Revisa tu correo</h1><p>Si el correo está registrado, te enviamos un enlace para crear una contraseña nueva. Vale 15 minutos.</p><Link to="/admin" className="login__alt">Volver a iniciar sesión</Link></div>
      ) : (
        <form className="login__form" onSubmit={submit}>
          <h1>Recuperar contraseña</h1><p className="muted">Escribe tu correo y te enviaremos un enlace.</p>
          <Field label="Correo"><input name="email" type="email" autoComplete="username" required autoFocus /></Field>
          {err && <p className="field__error" role="alert">{err}</p>}
          <Button type="submit" busy={busy} className="wide">Enviar enlace</Button>
          <Link to="/admin" className="login__alt">Volver</Link>
        </form>
      )}
    </Marco>
  );
}

// Define la contraseña nueva con el enlace recibido.
export function Restablecer() {
  const [sp] = useSearchParams(); const token = sp.get("token") ?? "";
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [hecho, setHecho] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErrs({}); setMsg("");
    const f = new FormData(e.currentTarget);
    if (f.get("nueva") !== f.get("repetir")) return setErrs({ repetir: "No coincide" });
    setBusy(true);
    try { await api("/auth/restablecer", { method: "POST", body: { token, nueva: f.get("nueva") } }); setHecho(true); }
    catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  return (
    <Marco>
      {hecho ? (
        <div className="login__form"><h1>Contraseña actualizada</h1><p>Ya puedes iniciar sesión con la nueva contraseña.</p><Link to="/admin" className="abtn abtn--primary">Iniciar sesión</Link></div>
      ) : (
        <form className="login__form" onSubmit={submit}>
          <h1>Contraseña nueva</h1>
          <Field label="Contraseña nueva" error={errs.nueva} hint="Mínimo 10 caracteres, con letras y números"><input name="nueva" type="password" autoComplete="new-password" required minLength={10} autoFocus /></Field>
          <Field label="Repetir contraseña" error={errs.repetir}><input name="repetir" type="password" autoComplete="new-password" required /></Field>
          {msg && !errs.nueva && <p className="field__error" role="alert">{msg}</p>}
          <Button type="submit" busy={busy} className="wide" disabled={!token}>Guardar contraseña</Button>
        </form>
      )}
    </Marco>
  );
}

// Cambio de contraseña (obligatorio en el primer ingreso)
export function CambiarPassword({ forzado, onClose }) {
  const { setUser, user } = useAuth();
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErrs({}); setMsg("");
    const f = new FormData(e.currentTarget);
    if (f.get("nueva") !== f.get("repetir")) { setErrs({ repetir: "No coincide" }); return; }
    setBusy(true);
    try { await api("/auth/cambiar-password", { method: "POST", body: { actual: f.get("actual"), nueva: f.get("nueva") } }); setUser({ ...user, debeCambiarPassword: false }); onClose(); }
    catch (x) { setErrs(erroresDe(x)); setMsg(x.message); setBusy(false); }
  }
  return (
    <Modal title="Cambiar contraseña" onClose={forzado ? () => {} : onClose} sinCerrar={forzado}>
      <form className="form-a" onSubmit={submit}>
        {forzado && <p>Por seguridad, define una contraseña nueva antes de continuar.</p>}
        <Field label="Contraseña actual"><input name="actual" type="password" autoComplete="current-password" required /></Field>
        <Field label="Contraseña nueva" error={errs.nueva} hint="Mínimo 10 caracteres, con letras y números"><input name="nueva" type="password" autoComplete="new-password" required minLength={10} /></Field>
        <Field label="Repetir contraseña nueva" error={errs.repetir}><input name="repetir" type="password" autoComplete="new-password" required /></Field>
        {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
        <Button type="submit" busy={busy}>Guardar contraseña</Button>
      </form>
    </Modal>
  );
}
