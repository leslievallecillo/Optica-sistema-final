import { useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { Button, ErrorBox, Field, ImagenCampo, PageHead, Skeleton, erroresDe, useToast, Campo } from "../ui.jsx";
import { maskLetras, maskCorreo, errNombre, errCorreo } from "../../lib/validar.js";
import { useAuth } from "../Auth.jsx";

export default function Perfil() {
  useTitle("Mi perfil");
  const toast = useToast(); const { user, setUser } = useAuth();
  const { data, error, loading, reload } = useApi("/auth/perfil");
  const [d, setD] = useState(null); const [errs, setErrs] = useState({}); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setD(data); }, [data]);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value }));
  const setV = (k) => (v) => setD((s) => ({ ...s, [k]: v }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try { await api("/auth/perfil", { method: "PUT", body: { nombres: d.nombres, apellidos: d.apellidos, email: d.email } }); setUser({ ...user, nombres: d.nombres, apellidos: d.apellidos, email: d.email }); toast("Perfil actualizado correctamente"); }
    catch (x) { setErrs(erroresDe(x)); setMsg(x.message); }
    setBusy(false);
  }
  return (
    <>
      <PageHead title="Mi perfil" sub={user.rol === "gerente" ? "Administrador financiero" : user.rol} />
      {error && <ErrorBox error={error} onRetry={reload} />}{(loading || !d) && !error && <Skeleton />}
      {d && (
        <div className="cols-2">
          <form className="panel form-a" onSubmit={guardar}>
            <div className="grid-2"><Campo label="Nombres" required value={d.nombres} onChange={setV("nombres")} mask={maskLetras} check={(v) => errNombre(v, 1)} error={errs.nombres} maxLength={60} /><Campo label="Apellidos" required value={d.apellidos} onChange={setV("apellidos")} mask={maskLetras} check={(v) => errNombre(v, 1)} error={errs.apellidos} maxLength={60} /></div>
            <Campo label="Correo" required type="email" value={d.email} onChange={setV("email")} mask={maskCorreo} check={errCorreo} error={errs.email} maxLength={120} />
            {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
            <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar cambios</Button></div>
          </form>
          <section className="panel">
            <h2>Foto</h2>
            <ImagenCampo label="foto" url={d.avatarUrl} endpoint="/auth/perfil/avatar" onUploaded={(u) => { setUser({ ...user, avatarUrl: u }); reload(); }} />
          </section>
        </div>
      )}
    </>
  );
}
