import Icon, { iconoDe } from "./Icon.jsx";
import { useLocation } from "react-router-dom";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, EVENTO_OCUPADO } from "../lib/api.js";
import { reducirImagen } from "../lib/imagen.js";
import { Alertas, alerta, alertaDe } from "./Alertas.jsx";

export function Field({ label, error, hint, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      <span className="field__label">{label}</span>
      {children}
      {hint && !error && <span className="field__hint">{hint}</span>}
      {error && <span className="field__error" role="alert">{error}</span>}
    </label>
  );
}

// Texto visible de un botón (para elegir su color según la acción).
const textoDe = (n) => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textoDe).join("") : n?.props?.children ? textoDe(n.props.children) : "");

// Un color por tipo de acción en todo el sistema:
//   primary  → acción principal (Guardar, Nuevo, Registrar)        azul sólido
//   ghost    → acción secundaria (Editar, Kardex, Imprimir)         blanco con borde
//   cancel   → Cancelar / Volver / Cerrar                          gris
//   success  → marcar, cobrar, confirmar un avance                  verde
//   danger   → anular, eliminar, desactivar, cerrar sesión          rojo
// "-soft" es la versión con borde (para filas de tablas); el sólido se usa en la confirmación.
function tonoDe(variant, texto) {
  if (variant !== "primary" && variant !== "ghost") return variant;
  const t = texto.trim().toLowerCase();
  if (/^(cancelar|volver|cerrar|no, volver)$/.test(t)) return "cancel";
  if (/^(anular|eliminar|borrar|desactivar|cerrar sesión|quitar|rechazar|dar de baja)/.test(t)) return variant === "ghost" ? "danger-soft" : "danger";
  if (/^(marcar|cobrar|reactivar|aplicar ajuste|entregar|aprobar|activar|registrar pago)/.test(t)) return variant === "ghost" ? "success-soft" : "success";
  return variant;
}

export function Button({ variant = "primary", busy, children, onClick, ...p }) {
  const texto = textoDe(children);
  const tono = tonoDe(variant, texto);
  const [propio, setPropio] = useState(false);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  // Si la acción es asíncrona, el botón queda bloqueado hasta que responda el servidor.
  const alPulsar = onClick && ((e) => {
    const r = onClick(e);
    if (tono === "cancel" && /^cancelar$/i.test(texto.trim())) alerta({ tipo: "info", titulo: "Cancelado", texto: "No se guardó ningún cambio." });
    if (typeof r?.then === "function") { setPropio(true); r.finally(() => vivo.current && setPropio(false)); }
  });
  const ocupado = busy || propio;
  return <button type="button" {...p} onClick={alPulsar} className={`abtn abtn--${tono} ${p.className ?? ""}`} disabled={p.disabled || ocupado} aria-busy={ocupado || undefined}>
    {ocupado ? <><span className="giro" aria-hidden="true" />{/^guardar/i.test(texto.trim()) ? "Guardando…" : "Procesando…"}</> : children}</button>;
}

export function Badge({ tone = "neutral", children }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}
const TONOS = { abierta: "warn", pagada: "ok", anulada: "bad", anulado: "bad", vendido: "ok", abierto: "neutral", programada: "neutral", confirmada: "ok", atendida: "ok", cancelada: "bad", no_asistio: "bad",
  taller: "neutral", solicitado: "neutral", en_proceso: "warn", terminado: "ok", entregado: "ok", cancelado: "bad", vigente: "ok", vencida: "bad", pendiente: "warn", resuelto: "ok", rechazado: "bad", nueva: "warn", atendida_: "ok" };
export const ESTADO = { no_asistio: "No asistió", en_proceso: "En proceso" };
export const EstadoBadge = ({ estado }) => <Badge tone={TONOS[estado] ?? "neutral"}>{ESTADO[estado] ?? estado.charAt(0).toUpperCase() + estado.slice(1)}</Badge>;

export function Modal({ title, onClose, children, wide, footer, sinCerrar }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current; if (!d.open) d.showModal();
    const onCancel = (e) => { e.preventDefault(); onClose(); };
    d.addEventListener("cancel", onCancel);
    return () => d.removeEventListener("cancel", onCancel);
  }, [onClose]);
  return (
    <dialog ref={ref} className={`modal ${wide ? "modal--wide" : ""}`} onMouseDown={(e) => e.target === ref.current && onClose()}>
      <div className="modal__box">
        <header className="modal__head"><h2>{title}</h2>{!sinCerrar && <button type="button" className="abtn abtn--cancel" onClick={onClose} aria-label="Cerrar">Cerrar</button>}</header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return null;
  return (
    <nav className="pager-a" aria-label="Paginación">
      <Button variant="ghost" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Anterior</Button>
      <span className="num">Página {meta.page} de {meta.pages}</span>
      <Button variant="ghost" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}>Siguiente</Button>
    </nav>
  );
}

export const Skeleton = ({ rows = 6 }) => (
  <div className="skeleton" aria-busy="true" aria-label="Cargando">{Array.from({ length: rows }, (_, i) => <span key={i} className="skeleton__row" />)}</div>
);
export const Empty = ({ title, children }) => (
  <div className="empty"><p className="empty__title">{title}</p>{children}</div>
);
export const ErrorBox = ({ error, onRetry }) => (
  <div className="errorbox" role="alert"><p>{error?.message ?? "Ocurrió un error."}</p>{onRetry && <Button variant="ghost" onClick={onRetry}>Reintentar</Button>}</div>
);

export function PageHead({ title, children, sub }) {
  const { pathname } = useLocation();
  return (
    <header className="pagehead">
      <span className="pagehead__ico" aria-hidden="true"><Icon name={iconoDe(pathname)} size={22} /></span>
      <div className="pagehead__txt"><h1>{title}</h1>{sub && <p className="pagehead__sub">{sub}</p>}</div>
      <div className="pagehead__actions">{children}</div>
    </header>
  );
}

// Resultado de cada acción (alerta animada) y señal de "procesando"
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [ocupado, setOcupado] = useState(false);
  const capa = useRef(null);
  const push = useCallback((text, tone = "ok") => alerta(alertaDe(text, tone)), []);
  useEffect(() => {
    let t;
    const f = (e) => { clearTimeout(t); if (!e.detail) setOcupado(false); else t = setTimeout(() => setOcupado(true), 200); };
    window.addEventListener(EVENTO_OCUPADO, f);
    return () => { clearTimeout(t); window.removeEventListener(EVENTO_OCUPADO, f); };
  }, []);
  // La capa va en el «top layer» para que se vea por encima de las ventanas emergentes.
  useEffect(() => {
    const c = capa.current; if (!c?.showPopover) return;
    if (c.matches(":popover-open")) c.hidePopover();
    if (ocupado) c.showPopover();
  }, [ocupado]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <Alertas />
      <div ref={capa} popover="manual" className="toasts" role="status" aria-live="polite">
        {ocupado && <p className="toast toast--wait"><span className="giro" aria-hidden="true" />Procesando…</p>}
      </div>
    </ToastCtx.Provider>
  );
}

// Búsqueda con sugerencias (clientes, productos...). `fetcher(q)` devuelve una lista.
export function Typeahead({ label, placeholder, fetcher, render, onSelect, minChars = 2, value, clearOnSelect, disabled }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);
  useEffect(() => {
    if (q.trim().length < minChars) { setItems([]); return undefined; }
    let alive = true;
    const t = setTimeout(() => fetcher(q.trim()).then((r) => { if (alive) { setItems(r); setActive(0); } }).catch(() => alive && setItems([])), 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q, fetcher, minChars]);
  useEffect(() => {
    const off = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", off); return () => document.removeEventListener("mousedown", off);
  }, []);
  const choose = (it) => { onSelect(it); setOpen(false); setQ(clearOnSelect ? "" : ""); };
  const onKey = (e) => {
    if (!open || !items.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    if (e.key === "Enter") { e.preventDefault(); choose(items[active]); }
    if (e.key === "Escape") setOpen(false);
  };
  return (
    <div className="typeahead" ref={box}>
      <Field label={label}>
        <input type="search" value={q} maxLength={80} placeholder={placeholder} disabled={disabled} autoComplete="off" role="combobox" aria-expanded={open && items.length > 0}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
      </Field>
      {value}
      {open && q.trim().length >= minChars && (
        <ul className="typeahead__list" role="listbox">
          {items.length === 0 && <li className="typeahead__empty">Sin resultados</li>}
          {items.map((it, i) => (
            <li key={it.id ?? i} role="option" aria-selected={i === active}>
              <button type="button" className={i === active ? "is-active" : ""} onMouseEnter={() => setActive(i)} onClick={() => choose(it)}>{render(it)}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Mensaje de error de un formulario: se muestra siempre, aunque el error sea de un campo que no está a la vista.
export function FormMsg({ msg, errs = {} }) {
  const ref = useRef(null);
  const marcados = Object.keys(errs).length > 0; const lista = [...new Set(Object.values(errs).filter(Boolean))];
  useEffect(() => {
    if (!msg) return;
    const campo = ref.current?.closest("form, .form-a")?.querySelector(".field:has(.field__error), td .field__error");
    (campo ?? ref.current)?.scrollIntoView({ block: "center" });
  }, [msg]);
  return msg && (!marcados || lista.length) ? <p ref={ref} className="field__error form-msg" role="alert">{marcados ? `Revisa los datos: ${lista.join(". ")}` : msg}</p> : null;
}

// Aplica los errores de validación del servidor a los campos.
export const erroresDe = (err) => Object.fromEntries((err?.details ?? []).map((d) => [d.field, d.message]));

// Sube una imagen reducida (máx. 1400 px, WebP) a la dirección indicada. Devuelve la dirección pública.
export async function subirImagen(path, file) {
  if (typeof file === "string") { const r = await api(path, { method: "POST", body: { enlace: file } }); return r.data.imagenUrl ?? r.data.logoUrl ?? r.data.avatarUrl; }
  const chica = await reducirImagen(file);
  const form = new FormData(); form.append("imagen", chica, chica.name || "imagen.webp");
  const r = await api(path, { method: "POST", form });
  return r.data.imagenUrl ?? r.data.logoUrl ?? r.data.avatarUrl;
}

// Selector de imagen con vista previa. Con `endpoint` la sube al elegirla; sin él, entrega el archivo con `onFile` para subirlo al guardar.
export function ImagenCampo({ label = "Imagen", url, endpoint, onUploaded, onFile, fondo, children }) {
  const toast = useToast();
  const [vista, setVista] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => () => vista && URL.revokeObjectURL(vista), [vista]);
  async function elegir(e) {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    if (onFile) { setVista(URL.createObjectURL(f)); onFile(f); return; }
    setBusy(true);
    try { const u = await subirImagen(endpoint, f); onUploaded?.(u); toast("Imagen guardada correctamente"); } catch (x) { toast(x.message, "bad"); }
    setBusy(false);
  }
  const [enlace, setEnlace] = useState("");
  async function usarEnlace() {
    const l = enlace.trim(); if (!l) return;
    if (!/^https:\/\//i.test(l)) { toast("El enlace debe empezar con https://", "bad"); return; }
    if (onFile) { setVista(l); onFile(l); setEnlace(""); return; }
    setBusy(true);
    try { const u = await subirImagen(endpoint, l); onUploaded?.(u); setEnlace(""); toast("Imagen guardada correctamente"); } catch (x) { toast(x.message, "bad"); }
    setBusy(false);
  }
  const mostrar = vista || url;
  return (
    <div className="imgfield">
      <div className={`imgfield__prev ${fondo ? "imgfield__prev--dark" : ""}`}>{mostrar ? <img src={mostrar} alt="Vista previa" /> : <span>Sin imagen</span>}</div>
      <div className="imgfield__ctl">
        <label className={`abtn abtn--ghost ${busy ? "is-busy" : ""}`}>
          {busy ? "Subiendo…" : mostrar ? `Cambiar ${label.toLowerCase()}` : `Subir ${label.toLowerCase()}`}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={elegir} disabled={busy} className="visually-hidden" />
        </label>
        <p className="field__hint">JPG, PNG o WebP. Se reduce sola antes de subirse para que el sitio cargue rápido.</p>
        <div className="imgfield__link">
          <input type="url" value={enlace} maxLength={500} onChange={(e) => setEnlace(e.target.value)} onBlur={() => { if (onFile && /^https:\/\/\S+\.\S+/i.test(enlace.trim())) usarEnlace(); }} placeholder="O pega un enlace https://…" aria-label="Enlace de la imagen" />
          <button type="button" className="abtn abtn--ghost" onClick={usarEnlace} disabled={busy || !enlace.trim()}>Usar enlace</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Icono de color para las cifras clave del Inicio y la Contabilidad.
export function KpiIcon({ name }) {
  return <span className="kpi__ico" aria-hidden="true"><Icon name={name} size={18} /></span>;
}

// Campo de texto con máscara (impide escribir caracteres no válidos) y revisión al salir del campo.
export function Campo({ label, value, onChange, mask, check, error, hint, className = "", type = "text", ...rest }) {
  const [tocado, setTocado] = useState(false);
  const vacio = rest.required && !String(value ?? "").trim();
  const local = tocado ? (vacio ? "Este dato es obligatorio" : check?.(value) ?? "") : "";
  const msg = error || local;
  return (
    <Field label={rest.required ? `${label} *` : label} error={msg} hint={hint} className={className}>
      <input type={type} value={value ?? ""} aria-invalid={!!msg} onChange={(e) => onChange(mask ? mask(e.target.value) : e.target.value)} onBlur={() => setTocado(true)} {...rest} required={false} aria-required={rest.required || undefined} />
    </Field>
  );
}

// Nombre con círculo de iniciales y una línea secundaria, para las tablas.
export function Persona({ nombre, sub, foto, children }) {
  const ini = String(nombre ?? "").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const tono = [...String(nombre ?? "")].reduce((a, c) => a + c.charCodeAt(0), 0) % 5;
  return (
    <span className="persona">
      {foto ? <img src={foto} alt="" className="persona__av" /> : <span className={`persona__av persona__av--${tono}`} aria-hidden="true">{ini}</span>}
      <span className="persona__txt">{children ?? <strong>{nombre}</strong>}{sub && <small>{sub}</small>}</span>
    </span>
  );
}

// Variación contra el período anterior. Sin dato anterior no se inventa un porcentaje.
export function Delta({ actual, previo }) {
  if (!previo) return <span className="delta">Sin período anterior</span>;
  const p = Math.round(((actual - previo) / previo) * 100);
  return <span className={`delta ${p > 0 ? "delta--sube" : p < 0 ? "delta--baja" : ""}`}><b>{p > 0 ? "↑ +" : p < 0 ? "↓ " : ""}{p}%</b> vs período anterior</span>;
}

// Gráfico de anillo con su lista: cada parte lleva nombre y porcentaje, no depende solo del color.
export function Dona({ filas, nombre = (x) => x }) {
  const total = filas.reduce((a, f) => a + f.monto, 0);
  if (!total) return <p className="muted">Sin datos en estas fechas.</p>;
  const partes = filas.length > 5 ? [...filas.slice(0, 4), { etiqueta: "Otros", monto: filas.slice(4).reduce((a, f) => a + f.monto, 0) }] : filas;
  let ac = 0;
  const tramos = partes.map((f, i) => { const a = ac; ac += (f.monto / total) * 100; return `var(--a-serie-${i + 1}) ${a}% ${ac}%`; });
  return (
    <div className="dona">
      <div className="dona__aro" style={{ background: `conic-gradient(${tramos.join(",")})` }} aria-hidden="true" />
      <ul>{partes.map((f, i) => <li key={f.etiqueta}><i style={{ background: `var(--a-serie-${i + 1})` }} aria-hidden="true" /><span>{nombre(f.etiqueta)}</span><strong className="num">{Math.round((f.monto / total) * 100)}%</strong></li>)}</ul>
    </div>
  );
}

// Importe en córdobas: solo deja escribir números y hasta dos decimales.
export function Importe({ value, onChange, ...props }) {
  const limpiar = (v) => { const [ent, ...dec] = v.replace(/,/g, ".").replace(/[^\d.]/g, "").split("."); return ent.slice(0, 8) + (dec.length ? `.${dec.join("").slice(0, 2)}` : ""); };
  return <input type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" {...props} value={value} onChange={(e) => onChange(limpiar(e.target.value))} />;
}
