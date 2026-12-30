import { nube } from "../../lib/nube.js";
import { useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { Button, ErrorBox, Field, ImagenCampo, PageHead, Skeleton, erroresDe, useToast, Campo } from "../ui.jsx";
import { maskNombreEmpresa, maskTexto, maskRuc, maskTelefono, maskCorreo, maskDireccion, errRuc, errTelefono, errCorreo, errDireccion } from "../../lib/validar.js";
import { refrescarNegocio } from "../../lib/store.js";
import { confirmar } from "../Alertas.jsx";

const sinEspacios = (v) => String(v).replace(/\s/g, "");

export default function Empresa() {
  useTitle("Datos de la empresa");
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/config/empresa");
  const [d, setD] = useState(null); const [errs, setErrs] = useState({}); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => { if (data) setD(data); }, [data]);
  const set = (k) => (e) => setD((s) => ({ ...s, [k]: e.target.value }));
  const setV = (k) => (v) => setD((s) => ({ ...s, [k]: v }));
  async function guardar(e) {
    e.preventDefault(); setBusy(true); setErrs({}); setMsg("");
    try { const { logoUrl, imagenPortada, imagenNosotros, hosting, ...body } = d; await api("/admin/config/empresa", { method: "PUT", body }); toast("Guardado correctamente. El sitio público ya lo muestra."); await refrescarNegocio(); reload(); }
    catch (x) { setErrs(erroresDe(x)); setMsg(x.message); }
    setBusy(false);
  }
  async function restaurarLogo() {
    if (!(await confirmar("¿Volver al logo original de Óptica 2020?"))) return;
    try { await api("/admin/config/empresa/logo", { method: "DELETE" }); toast("Logo original restaurado correctamente"); await refrescarNegocio(); reload(); } catch (x) { toast(x.message, "bad"); }
  }
  return (
    <>
      <PageHead title="Datos de la empresa" sub="Lo que escribas aquí aparece en el sitio público (contacto, pie de página y horario)." />
      {error && <ErrorBox error={error} onRetry={reload} />}{(loading || !d) && !error && <Skeleton />}
      {d && (
        <div className="cols-2">
          <form className="panel form-a" onSubmit={guardar}>
            <Campo label="Nombre del negocio" required value={d.nombre} onChange={setV("nombre")} mask={maskNombreEmpresa} error={errs.nombre} maxLength={120} />
            <Campo label="Lema" value={d.lema} onChange={setV("lema")} mask={maskTexto} error={errs.lema} maxLength={160} />
            <div className="grid-2">
              <Campo label="RUC" value={d.ruc} onChange={setV("ruc")} mask={maskRuc} check={errRuc} error={errs.ruc} maxLength={14} />
              <Campo label="Teléfono" type="tel" inputMode="numeric" value={d.telefono} onChange={setV("telefono")} mask={maskTelefono} check={errTelefono} error={errs.telefono} maxLength={9} />
              <Campo label="WhatsApp" type="tel" inputMode="numeric" value={d.whatsapp} onChange={setV("whatsapp")} mask={maskTelefono} check={errTelefono} error={errs.whatsapp} maxLength={9} />
              <Campo label="Correo" type="email" value={d.correo} onChange={setV("correo")} mask={maskCorreo} check={errCorreo} error={errs.correo} maxLength={120} />
            </div>
            <Campo label="Dirección" value={d.direccion} onChange={setV("direccion")} mask={maskDireccion} check={errDireccion} error={errs.direccion} maxLength={200} />
            <Campo label="Horario de atención" value={d.horario} onChange={setV("horario")} mask={maskTexto} error={errs.horario} maxLength={240} />
            <h2 className="spaced">Redes sociales y mapa</h2>
            <Campo label="Facebook" type="url" value={d.facebook} onChange={setV("facebook")} mask={sinEspacios} error={errs.facebook} maxLength={300} placeholder="https://www.facebook.com/tu-pagina" />
            <Campo label="Instagram" type="url" value={d.instagram} onChange={setV("instagram")} mask={sinEspacios} error={errs.instagram} maxLength={300} placeholder="https://www.instagram.com/tu_usuario" />
            <Campo label="TikTok" type="url" value={d.tiktok} onChange={setV("tiktok")} mask={sinEspacios} error={errs.tiktok} maxLength={300} placeholder="https://www.tiktok.com/@tu_usuario" />
            <Campo label="Mapa de Google (opcional)" type="url" value={d.mapaEmbed} onChange={setV("mapaEmbed")} mask={sinEspacios} error={errs.mapaEmbed} maxLength={300}
              hint="Sin esto, el mapa se arma con la dirección. Para fijar el punto exacto: en Google Maps, Compartir > Insertar un mapa, y pega solo el enlace que sale en src=" />
            {msg && !Object.keys(errs).length && <p className="field__error" role="alert">{msg}</p>}
            <div className="form-a__foot"><Button type="submit" busy={busy}>Guardar cambios</Button></div>
          </form>
          <section className="panel">
            <h2>Logo del negocio</h2>
            <p className="muted">Aparece en el sitio, en el sistema y en la pestaña del navegador. Mejor con fondo transparente (PNG).</p>
            <ImagenCampo label="logo" fondo url={d.logoUrl || nube("/img/logo-2020.png")} endpoint="/admin/config/empresa/logo" onUploaded={async () => { await refrescarNegocio(); reload(); }}>
              {d.logoUrl && <button type="button" className="linkish" onClick={restaurarLogo}>Volver al logo original</button>}
            </ImagenCampo>
          </section>
        </div>
      )}
    </>
  );
}
