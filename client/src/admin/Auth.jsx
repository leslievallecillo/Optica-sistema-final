import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Button, Field, Modal, erroresDe, useToast } from "./ui.jsx";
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
  const loginGoogle = useCallback(async (credential) => { const r = await api("/auth/google", { method: "POST", body: { credential } }); setAviso(""); setUser(r.data); }, []);
  return <AuthCtx.Provider value={{ loginGoogle, user, setUser, login, logout, tiene, aviso }}>{children}</AuthCtx.Provider>;
}

const Trazo = ({ d }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
// Dos paneles: a la izquierda la óptica, a la derecha el formulario.
function Marco({ children }) {
  return (
    <main className="login">
      <div className="login__card">
        <aside className="login__arte">
          <div className="login__marca"><Logo className="login__logo" size={56} /><span><strong>Óptica 20/20</strong></span></div>
          <figure className="tabla-vision">
            <div role="img" aria-label="Tabla optométrica que termina en 20/20">
              {[["E", "20/200"], ["FP", "20/100"], ["TOZ", "20/70"], ["LPED", "20/50"], ["PECFD", "20/40"], ["EDFCZP", "20/30"]].map(([l, v], i) => (
                <p key={v} style={{ "--i": i }}><small>{v}</small><span>{l}</span></p>))}
              <p className="tabla-vision__meta" style={{ "--i": 6 }}><small>20/20</small><span>FELOPZD</span></p>
            </div>
          </figure>
        </aside>
        <section className="login__lado">
          <div className="login__arriba">
            <Link to="/catalogo" className="login__volver"><Trazo d="M19 12H5M11 6l-6 6 6 6" />Volver al catálogo</Link>
            <ThemeToggle className="login__theme" />
          </div>
          <div className="login__caja">{children}</div>
          <p className="login__pie">Óptica 20/20 · Managua</p>
        </section>
      </div>
    </main>
  );
}

// Botón oficial de Google. Sin ID de cliente configurado explica qué falta, en vez de no hacer nada.
function Google({ onError }) {
  const { loginGoogle } = useAuth();
  const [clientId, setClientId] = useState(undefined);
  const caja = useRef(null);
  useEffect(() => { api("/auth/opciones").then((r) => setClientId(r.data.googleClientId)).catch(() => setClientId(null)); }, []);
  useEffect(() => {
    if (!clientId) return;
    const pintar = () => {
      if (!caja.current) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => loginGoogle(r.credential).catch((x) => onError(x.message)) });
      window.google.accounts.id.renderButton(caja.current, { type: "standard", theme: "outline", size: "large", text: "signin_with", locale: "es", width: Math.min(caja.current.offsetWidth, 400) });
    };
    if (window.google?.accounts?.id) { pintar(); return; }
    let s = document.querySelector("script[data-gsi]");
    if (!s) { s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.dataset.gsi = ""; document.head.append(s); }
    s.addEventListener("load", pintar);
    return () => s.removeEventListener("load", pintar);
  }, [clientId, loginGoogle, onError]);
  if (clientId) return <div ref={caja} className="login__gsi" />;
  return (
    <button type="button" className="login__google" disabled={clientId === undefined} onClick={() => onError("El acceso con Google todavía no está activado. Entra con tu correo y contraseña.")}>
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.3 5.7c4.3-4 7.2-9.9 7.2-17.4z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2.2 1.5-5 2.3-8.6 2.3-6.3 0-11.6-4.2-13.5-10.1l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
      Entrar con Google
    </button>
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

const CLAVE_CORREO = "optica:correo";

export function Login() {
  const { login, aviso } = useAuth();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [recordado] = useState(() => localStorage.getItem(CLAVE_CORREO) ?? "");
  async function submit(e) {
    e.preventDefault(); setErr(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await login(f.get("email"), f.get("password"));
      if (f.get("recordar")) localStorage.setItem(CLAVE_CORREO, f.get("email")); else localStorage.removeItem(CLAVE_CORREO);
    } catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <Marco>
      <form className="login__form" onSubmit={submit}>
        <h1>Bienvenido de nuevo</h1>
        <p className="muted">Inicia sesión para continuar.</p>
        {aviso && <p className="login__aviso" role="status">{aviso}</p>}
        <Field label="Correo"><input name="email" type="email" autoComplete="username" placeholder="tucorreo@ejemplo.com" defaultValue={recordado} required autoFocus={!recordado} /></Field>
        <div className="field">
          <span className="login__fila"><label className="field__label" htmlFor="clave">Contraseña</label><Link to="/admin/recuperar">¿Olvidaste tu contraseña?</Link></span>
          <Clave id="clave" name="password" autoComplete="current-password" required autoFocus={!!recordado} />
        </div>
        <label className="check"><input type="checkbox" name="recordar" defaultChecked={!!recordado} />Recordar mi correo en este equipo</label>
        {err && <p className="field__error" role="alert">{err}</p>}
        <Button type="submit" busy={busy} className="wide">Iniciar sesión</Button>
        <p className="login__o"><span>o</span></p>
        <Google onError={setErr} />
        <p className="login__sin">¿No tienes cuenta? Pídela al administrador.</p>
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
  const toast = useToast();
  const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErrs({}); setMsg("");
    const f = new FormData(e.currentTarget);
    if (f.get("nueva") !== f.get("repetir")) { setErrs({ repetir: "No coincide" }); return; }
    setBusy(true);
    try { await api("/auth/cambiar-password", { method: "POST", body: { actual: f.get("actual"), nueva: f.get("nueva") } }); setUser({ ...user, debeCambiarPassword: false }); toast("Contraseña actualizada correctamente"); onClose(); }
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
