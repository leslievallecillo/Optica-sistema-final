// Textos que se envían al cliente por WhatsApp (y por correo, sin los asteriscos de negrita).
import { money } from "../lib/format.js";

const dia = (iso, opciones) => {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-NI", { ...opciones, timeZone: "UTC" });
};
const hora12 = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
};
const carta = (cliente, negocio, ...parrafos) => [`Hola, ${cliente}. Le saludamos de ${negocio || "Óptica 2020"}.`, ...parrafos.filter(Boolean)].join("\n\n");
export const sinNegrita = (t) => t.replace(/\*/g, "");

export const msgCita = (c, negocio) => carta(c.cliente, negocio,
  `Le recordamos que tiene una cita programada para el ${dia(c.fecha, { weekday: "long", day: "numeric", month: "long" }).replace(",", "")} a las ${hora12(c.hora)}`.replace(/\.?$/, "."),
  "¡Será un gusto atenderle!");

export function msgEntrega(o, negocio) {
  const cuerpo = o.estado === "terminado" ? "Le informamos que sus lentes ya están listos para retirar."
    : `Le informamos que sus lentes se encuentran en proceso${o.fechaEstimada ? ` y estarán listos para el ${dia(o.fechaEstimada, { day: "numeric", month: "long", year: "numeric" })}` : ""}.`;
  return carta(o.cliente, negocio, cuerpo, o.saldo > 0 && `*Saldo pendiente:* ${money(o.saldo)}.`, "¡Gracias por su preferencia!");
}

export const msgRenovacion = (r, negocio) => carta(r.cliente, negocio,
  `Ya es momento de renovar el examen de la vista de ${r.beneficiario}.`, "¿Le agendamos una cita?");

export const msgVenta = (v, negocio) => carta(v.cliente, negocio,
  `Este es el detalle de su compra *${v.numero}*:`,
  v.items.map((i) => `• ${i.cantidad} x ${i.descripcion}: ${money(i.subtotal)}`).join("\n"),
  [`*Total:* ${money(v.total)}.`, `*Pagado:* ${money(v.pagado)}.`, v.saldo > 0 && `*Saldo pendiente:* ${money(v.saldo)}.`].filter(Boolean).join("\n"),
  "¡Gracias por su preferencia!");

export const msgCotizacion = (q, negocio, validaHasta) => carta(q.cliente, negocio,
  `Esta es su cotización *${q.numero}*:`,
  q.items.map((i) => `• ${i.cantidad} x ${i.descripcion}${i.detalle && i.tipo === "lente" ? ` (${i.detalle})` : ""}: ${money(i.subtotal)}`).join("\n"),
  [q.descuento > 0 && `Descuento ${q.descuentoPct} %: - ${money(q.descuento)}`, `*Total:* ${money(q.total)}.`, `Válida hasta el ${validaHasta}.`].filter(Boolean).join("\n"),
  "¡Gracias por su preferencia!");

export const msgCobro = (v, negocio) => carta(v.cliente, negocio,
  `Le recordamos que su compra *${v.numero}* tiene un saldo pendiente.`, `*Saldo pendiente:* ${money(v.saldo)}.`, "¡Gracias por su preferencia!");

export const msgSeguimiento = (q, negocio) => carta(q.cliente, negocio,
  `Su cotización *${q.numero}* por ${money(q.total)} sigue disponible hasta el ${dia(q.validaHasta, { day: "numeric", month: "long", year: "numeric" })}.`, "¿Le ayudamos con su pedido?");
