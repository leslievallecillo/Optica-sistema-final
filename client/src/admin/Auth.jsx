import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Button, Field, Modal, erroresDe } from "./ui.jsx";
import Logo from "../components/Logo.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

const INACTIVIDAD_MS = 30 * 60_000;   // igual que el servidor
const LATIDO_MS = 45_000;             // cada cuánto se comprueba si la sesión sigue abierta

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);   // undefined = comprobando, null = sin sesión
  const [aviso, setAviso] = useState("");         // por qué se cerró la sesión (otro dispositivo, inactividad…)
  useEffect(() => { api("/auth/me").then((r) => setUser(r.data)).catch(() => setUser(null)); }, []);
  useEffect(() => {
    const f = (e) => { setUser(null); if (e.detail) setAviso(e.detail); };
    window.addEventListener("optica:sesion-expirada", f);
    return () => window.removeEventListener("optica:sesion-expirada", f);
  }, []);
  const login = useCallback(async (email, password) => { const r = await api("/auth/login", { method: "POST", body: { email, password } }); setAviso(""); setUser(r.data); }, []);
  const logout = useCallback(async (motivo = "") => { await api("/auth/logout", { method: "POST" }).catch(() => {}); setAviso(motivo); setUser(null); }, []);

  // Con la sesión abierta: se comprueba cada poco si sigue vigente (si entraron con este usuario en otro dispositivo,
  // aquí se corta) y se cierra sola tras 30 minutos sin mover el mouse ni usar el teclado.
  useEffect(() => {
    if (!user) return undefined;
    let ultima = Date.now();
    const actividad = () => { ultima = Date.now(); };
    const eventos = ["pointerdown", "keydown", "scroll", "touchstart"];
    eventos.forEach((e) => window.addEventListener(e, actividad, { passive: true }));
    const revisar = () => {
      if (Date.now() - ultima >= INACTIVIDAD_MS) { logout("Tu sesión se cerró por inactividad. Vuelve a iniciar sesión."); return; }
      if (document.visibilityState === "visible") api("/auth/me", { latido: true }).catch(() => {});
    };
    const t = setInterval(revisar, LATIDO_MS);
    const alVolver = () => document.visibilityState === "visible" && revisar();
    document.addEventListener("visibilitychange", alVolver);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", alVolver); eventos.forEach((e) => window.removeEventListener(e, actividad)); };
  }, [user, logout]);

  const tiene = useCallback((m) => !!user?.modulos.includes(m), [user]);
  return <AuthCtx.Provider value={{ user, setUser, login, logout, tiene, aviso }}>{children}</AuthCtx.Provider>;
}

function Marco({ children }) {
  return (
    <main className="login">
      <aside className="login__arte">
        {/* Foto de la fachada tomada del TikTok de la óptica */}
        <img src="/img/optica/fachada.webp" alt="Entrada de Óptica 20/20 en Managua" />
        <div className="login__marca">
          <Logo className="login__logo" size={64} />
          <p className="login__lema">Sistema de gestión</p>
        </div>
      </aside>
      <section className="login__lado">
        <div className="login__arriba">
          <Link to="/" className="login__volver">← Sitio público</Link>
          <ThemeToggle className="login__theme" />
        </div>
        <div className="login__card">{children}</div>
        <p className="login__pie">Óptica 20/20 · Managua</p>
      </section>
    </main>
  );
}

function Clave(props) {
  const [ver, setVer] = useState(false);
  return (
    <span className="login__clave">
      <input {...props} type={ver ? "text" : "password"} />
      <button type="button" className="login__ver" aria-pressed={ver} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={() => setVer((v) => !v)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{ver && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  );
}

export function Login() {
  const { login, aviso } = useAuth();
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
        <h1>Hola de nuevo</h1>
        <p className="muted">Entra con tu correo para abrir el sistema de la óptica.</p>
        {aviso && <p className="login__aviso" role="status">{aviso}</p>}
        <Field label="Correo"><input name="email" type="email" autoComplete="username" required autoFocus /></Field>
        <Field label="Contraseña"><Clave name="password" autoComplete="current-password" required /></Field>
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
