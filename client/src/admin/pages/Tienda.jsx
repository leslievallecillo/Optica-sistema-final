import { useEffect, useState } from "react";
import { api } from "../../lib/api.js";
import { useApi, useTitle } from "../../lib/hooks.js";
import { refrescarNegocio } from "../../lib/store.js";
import { Button, ErrorBox, Field, PageHead, Skeleton, subirImagen, useToast } from "../ui.jsx";
import { confirmar } from "../Alertas.jsx";

const COLORES = [["", "Original"], ["#1d4ed8", "Azul"], ["#0e6e68", "Verde"], ["#9f1239", "Vino"], ["#6d28d9", "Morado"]];
const ENLACES = [["", "Sin enlace"], ["/catalogo", "Catálogo"], ["/promociones", "Promociones"], ["/servicios", "Servicios"], ["/contacto", "Contacto"]];

export default function Tienda() {
  useTitle("Personalizar tienda");
  const toast = useToast();
  const { data, error, reload } = useApi("/admin/config/tienda");
  const [d, setD] = useState(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [pagina, setPagina] = useState("/"); const [version, setVersion] = useState(0);
  useEffect(() => { if (data) setD(data); }, [data]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Skeleton />;
  const sucio = data != null && JSON.stringify(d) !== JSON.stringify(data);

  const poner = (g, k, v) => setD((s) => (g ? { ...s, [g]: { ...s[g], [k]: v } } : { ...s, [k]: v }));
  const txt = (g, k, label, max, hint) => <Field label={label} hint={hint}><input value={d[g][k]} maxLength={max} onChange={(e) => poner(g, k, e.target.value)} /></Field>;
  const sel = (g, k, label, opciones) => <Field label={label}><select value={d[g][k]} onChange={(e) => poner(g, k, e.target.value)}>{opciones.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>;
  // Elegir entre pocas opciones se hace tocando la que se quiere, sin abrir listas.
  const opciones = (etiqueta, valor, lista, cambiar, clase) => (
    <div className="pers__grupo" role="radiogroup" aria-label={etiqueta}><span>{etiqueta}</span>
      <div>{lista.map(([v, l, muestra]) => <button key={v} type="button" role="radio" aria-checked={valor === v} className={`pers__op ${clase ?? ""}`} onClick={() => cambiar(v)}>{muestra}{l}</button>)}</div>
    </div>);
  const foto = (g, label, hint) => (
    <div className="ajuste-foto">
      <Field label={label} hint={hint}><input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { poner(g, "imagen", await subirImagen("/admin/config/tienda/imagen", f)); } catch (x) { toast(x.message, "bad"); }
      }} /></Field>
      {d[g].imagen && <><img src={d[g].imagen} alt="" /><Button variant="ghost" onClick={() => poner(g, "imagen", "")}>Quitar imagen</Button></>}
    </div>
  );
  const bloque = (n, titulo, ayuda, hijos, interruptor) => (
    <section className="panel pers__bloque">
      <header><span aria-hidden="true">{n}</span><div><h2>{titulo}</h2><p>{ayuda}</p></div></header>
      {interruptor && <label className="pers__switch"><input type="checkbox" role="switch" checked={d[interruptor].activo} onChange={(e) => poner(interruptor, "activo", e.target.checked)} /> {d[interruptor].activo ? "Se está mostrando" : "Oculto"}</label>}
      {(!interruptor || d[interruptor].activo) && <div className="form-a">{hijos}</div>}
    </section>);
  async function guardar(valores = d) {
    setBusy(true); setMsg("");
    try {
      const r = await api("/admin/config/tienda", { method: "PUT", body: valores });
      setD(r.data); reload(); refrescarNegocio(); setVersion((v) => v + 1); toast("Tienda actualizada");
    } catch (x) { setMsg(x.message); }
    setBusy(false);
  }
  const restablecer = async () => await confirmar("¿Volver a la apariencia de fábrica? Se pierden estos ajustes.") && guardar({});

  return (
    <>
      <PageHead title="Personalizar tienda" sub="Cambia lo que quieras, pulsa Guardar y revisa el resultado en la vista previa.">
        <a className="abtn abtn--ghost" href="/" target="_blank" rel="noopener noreferrer">Ver tienda</a>
        <Button variant="ghost" onClick={restablecer}>Volver al original</Button>
      </PageHead>
      <div className="ajustes">
        <div className="ajustes__lista">
          {/* bloque() se llama como función para que escribir no vuelva a montar los campos */}
          {bloque(1, "Color y botones", "Cómo se ven los botones del sitio.", <>
            {opciones("Color", d.color, COLORES.map(([v, l]) => [v, l, <i key={v} style={{ background: v || "#1b150f" }} />]), (v) => poner(null, "color", v), "pers__color")}
            <label className="pers__otro">Otro color <input type="color" value={d.color || "#1b150f"} onChange={(e) => poner(null, "color", e.target.value)} /></label>
            {opciones("Forma", d.botones, [["pastilla", "Ovalados"], ["redondeado", "Redondeados"], ["recto", "Cuadrados"]], (v) => poner(null, "botones", v))}
          </>)}
          {bloque(2, "Aviso de arriba", "Una franja delgada en la parte superior, para anunciar algo corto.", <>
            {txt("anuncio", "texto", "Qué dice el aviso", 120, "Ejemplo: Examen de la vista gratis este mes")}
            {sel("anuncio", "enlace", "Al tocarlo lleva a", ENLACES)}
          </>, "anuncio")}
          {bloque(3, "Portada", "Lo primero que ve quien entra a la página.", <>
            {opciones("Qué se muestra", d.portada.modo, [["3d", "Monturas en 3D"], ["imagen", "Una foto mía"]], (v) => poner("portada", "modo", v))}
            {d.portada.modo === "imagen" && <>
              {foto("portada", "Foto de portada", "Horizontal, ideal 1600 × 800")}
              {txt("portada", "titulo", "Título", 70)}{txt("portada", "texto", "Descripción", 160)}{txt("portada", "boton", "Texto del botón", 30)}
              <Field label={`Oscurecer la foto: ${d.portada.oscuridad} %`} hint="Para que el texto se lea mejor"><input type="range" min="0" max="80" step="5" value={d.portada.oscuridad} onChange={(e) => poner("portada", "oscuridad", Number(e.target.value))} /></Field>
            </>}
          </>)}
          {bloque(4, "Promoción", "Un recuadro destacado en la portada y en el catálogo.", <>
            {txt("banner", "titulo", "Título", 70, "Ejemplo: 2x1 en monturas")}{txt("banner", "texto", "Texto", 160)}
            {sel("banner", "enlace", "El botón lleva a", ENLACES)}{txt("banner", "boton", "Texto del botón", 30)}{foto("banner", "Imagen (opcional)")}
          </>, "banner")}
          <div className="pers__guardar">
            <p role="status">{msg ? <span className="field__error">{msg}</span> : sucio ? "Tienes cambios sin guardar" : "Todo está guardado"}</p>
            <Button onClick={() => guardar()} busy={busy} disabled={!sucio}>Guardar cambios</Button>
          </div>
        </div>
        <section className="ajustes__vista panel" aria-label="Vista previa">
          <div className="ajustes__tabs">
            {[["/", "Portada"], ["/catalogo", "Catálogo"]].map(([p, l]) => <button key={p} type="button" className={`ptab ${pagina === p ? "is-on" : ""}`} aria-pressed={pagina === p} onClick={() => setPagina(p)}>{l}</button>)}
          </div>
          <iframe key={`${pagina}-${version}`} src={pagina} title="Vista previa de la tienda" />
        </section>
      </div>
    </>
  );
}
