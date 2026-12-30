// Enlace para escribirle a alguien por WhatsApp con el mensaje ya redactado. No envía nada solo:
// abre WhatsApp y la persona decide si lo envía. Devuelve null si no hay un número utilizable.
export function enlaceWhatsApp(telefono, mensaje) {
  const n = String(telefono ?? "").replace(/\D/g, "");
  const numero = n.length === 8 ? `505${n}` : n.length === 11 && n.startsWith("505") ? n : null;
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}` : null;
}
