import { maskLetras, maskCorreo, maskTelefono } from "../lib/validar.js";
import { useState } from "react";
import { api } from "../lib/api.js";

const SUBJECTS = [
  ["cita", "Pedir una cita"],
  ["consulta", "Hacer una consulta"],
  ["producto", "Preguntar por un producto"],
  ["otro", "Otro motivo"],
];

export default function InquiryForm({ defaultSubject = "cita", productSlug, productName }) {
  const [status, setStatus] = useState("idle"); // idle | sending | done | error
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (data.website) return; // campo trampa para bots
    const malos = {};
    if (data.name.trim().length < 2) malos.name = "Escribe tu nombre";
    if (!data.email && !data.phone) malos.email = "Déjanos un correo o un teléfono para responderte";
    else if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) malos.email = "Revisa el correo (ejemplo: nombre@gmail.com)";
    if (data.phone && data.phone.replace(/\D/g, "").length !== 8) malos.phone = "El teléfono debe tener 8 dígitos";
    if (data.message.trim().length < 10) malos.message = "Cuéntanos un poco más (mínimo 10 caracteres)";
    if (Object.keys(malos).length) {
      setErrors(malos); setStatus("error"); setMessage("Revisa los campos marcados.");
      form.elements[Object.keys(malos)[0]]?.focus();
      return;
    }
    setStatus("sending");
    setErrors({});
    setMessage("");
    try {
      await api("/inquiries", {
        method: "POST",
        body: { name: data.name, email: data.email, phone: data.phone, subject: data.subject, message: data.message, productSlug },
      });
      setStatus("done");
      form.reset();
    } catch (err) {
      setStatus("error");
      if (err.details?.length) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
        setMessage("Revisa los campos marcados.");
      } else {
        setMessage(err.message);
      }
    }
  }

  if (status === "done") {
    return (
      <div className="stock form form--done" role="status">
        <h3>Recibimos tu mensaje</h3>
        <p>Te responderemos por el medio que nos dejaste.</p>
        <button type="button" className="btn btn--ghost" onClick={() => setStatus("idle")}>Enviar otro mensaje</button>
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
        <input id="f-name" name="name" autoComplete="name" required maxLength={80} {...field("name")} onChange={(e) => { e.target.value = maskLetras(e.target.value); }} />
        {errors.name && <p className="form__err" id="err-name">{errors.name}</p>}
      </div>
      <div className="form__pair">
        <div className="form__row">
          <label htmlFor="f-email">Correo</label>
          <input id="f-email" name="email" type="email" autoComplete="email" maxLength={120} {...field("email")} onChange={(e) => { e.target.value = maskCorreo(e.target.value); }} />
          {errors.email && <p className="form__err" id="err-email">{errors.email}</p>}
        </div>
        <div className="form__row">
          <label htmlFor="f-phone">Teléfono</label>
          <input id="f-phone" name="phone" type="tel" autoComplete="tel" inputMode="numeric" maxLength={9} placeholder="8877-6655" {...field("phone")} onChange={(e) => { e.target.value = maskTelefono(e.target.value); }} />
          {errors.phone && <p className="form__err" id="err-phone">{errors.phone}</p>}
        </div>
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
          defaultValue={productName ? `Quisiera más información sobre ${productName}.` : ""} />
        {errors.message && <p className="form__err" id="err-message">{errors.message}</p>}
      </div>
      <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <div className="form__foot">
        <button className="btn" type="submit" disabled={status === "sending"} aria-busy={status === "sending"}>
          {status === "sending" ? "Enviando" : "Enviar mensaje"}
        </button>
        <p className="form__err" role="alert">{message}</p>
      </div>
    </form>
  );
}
