import { useState } from "react";
import { maskNombre, maskTexto } from "../lib/validar.js";
import { useNegocio } from "../lib/store.js";
import { waLink } from "./Icons.jsx";

const SUBJECTS = [
  ["cita", "Pedir una cita"],
  ["consulta", "Hacer una consulta"],
  ["producto", "Preguntar por un producto"],
  ["otro", "Otro motivo"],
];

// El mensaje sale por el WhatsApp de la óptica: se abre con todo escrito y el cliente solo lo envía.
export default function InquiryForm({ defaultSubject = "cita", productSlug, productName }) {
  const n = useNegocio();
  const numero = n?.whatsapp;
  const [errors, setErrors] = useState({});
  const [enlace, setEnlace] = useState("");

  function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const malos = {};
    if (d.name.trim().length < 2) malos.name = "Escribe tu nombre";
    if (d.message.trim().length < 10) malos.message = "Cuéntanos un poco más (mínimo 10 caracteres)";
    setErrors(malos);
    if (Object.keys(malos).length) { form.elements[Object.keys(malos)[0]]?.focus(); return; }
    const motivo = SUBJECTS.find(([v]) => v === d.subject)?.[1];
    const url = waLink(numero, `Hola, soy ${d.name.trim()}.\nMotivo: ${motivo}${productSlug ? ` (${productName}, código ${productSlug})` : ""}\n\n${d.message.trim()}`);
    setEnlace(url);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  if (enlace) {
    return (
      <div className="stock form form--done" role="status">
        <h3>Tu mensaje está listo en WhatsApp</h3>
        <p>Solo falta que pulses enviar allá. Si no se abrió, usa este botón.</p>
        <a className="btn" href={enlace} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
        <button type="button" className="btn btn--ghost" onClick={() => setEnlace("")}>Escribir otro mensaje</button>
      </div>
    );
  }

  const field = (name) => ({
    "aria-invalid": errors[name] ? "true" : undefined,
    "aria-describedby": errors[name] ? `err-${name}` : undefined,
  });

  return (
    <form className="stock form" onSubmit={onSubmit} noValidate>
      <h3 className="form__title">{productName ? `Consulta por ${productName}` : "Escríbenos"}</h3>
      <div className="form__row">
        <label htmlFor="f-name">Nombre</label>
        <input id="f-name" name="name" autoComplete="name" required maxLength={80} {...field("name")} onChange={(e) => { e.target.value = maskNombre(e.target.value); }} />
        {errors.name && <p className="form__err" id="err-name">{errors.name}</p>}
      </div>
      <div className="form__row">
        <label htmlFor="f-subject">Motivo</label>
        <select id="f-subject" name="subject" defaultValue={productSlug ? "producto" : defaultSubject}>
          {SUBJECTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div className="form__row">
        <label htmlFor="f-message">Mensaje</label>
        <textarea id="f-message" name="message" rows={4} required maxLength={1500} {...field("message")}
          onBlur={(e) => { e.target.value = maskTexto(e.target.value); }}
          defaultValue={productName ? `Quisiera más información sobre ${productName}.` : ""} />
        {errors.message && <p className="form__err" id="err-message">{errors.message}</p>}
      </div>
      <div className="form__foot">
        <button className="btn" type="submit" disabled={!numero}>Enviar por WhatsApp</button>
        {n && !numero && <p className="form__err">Por ahora escríbenos por teléfono o visítanos en la óptica.</p>}
      </div>
    </form>
  );
}
