// Máscaras y revisiones en el navegador. El servidor repite todas estas reglas (y revisa también el municipio de la cédula).
const LETRA = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ";
const LETRAS_CEDULA = "ABCDEFGHJKLMNPQRSTUVWXY";

export const maskCedula = (v) => {
  let nums = "", letra = "";
  for (const ch of String(v).toUpperCase()) {
    if (/\d/.test(ch)) { if (nums.length < 13 && !letra) nums += ch; }
    else if (nums.length === 13 && !letra && /[A-Y]/.test(ch)) letra = ch;
  }
  return [nums.slice(0, 3), nums.slice(3, 9), nums.slice(9, 13) + letra].filter(Boolean).join("-");
};
export const maskTelefono = (v) => {
  let d = String(v).replace(/\D/g, "");
  if (d.length > 8 && d.startsWith("505")) d = d.slice(3);
  d = d.slice(0, 8);
  return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
};
// Quita lo que no se admite. Los saltos de línea al pegar cuentan como un espacio, para no unir palabras.
const limpia = (permitidos) => { const re = new RegExp(`[^${permitidos}]`, "g"); return (v) => String(v).replace(/\s+/g, " ").replace(re, "").replace(/^\s+/, "").replace(/\s{2,}/g, " "); };
export const maskLetras = limpia(`${LETRA} `);
export const maskNombre = limpia(`${LETRA} '`);   // D'Arce, D'Escoto
export const maskNombreEmpresa = limpia(`${LETRA}0-9 &.,'-`);
export const maskDireccion = limpia(`${LETRA}0-9 .,#°º/-`);
export const maskTexto = limpia(`${LETRA}0-9 .,;:()#%/¿?¡!"'&+$°º_@-`);
export const maskCorto = limpia(`${LETRA}0-9 .,()#%/&+'"°-`);   // modelo, color, material, forma y etiquetas
export const maskCodigo = (v) => String(v).toUpperCase().replace(/[^A-Z0-9-]/g, "");
export const maskRuc = (v) => String(v).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 14);
export const maskCorreo = (v) => String(v).toLowerCase().replace(/[^a-z0-9._+@-]/g, "");

export function errCedula(v) {
  const c = String(v ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (!c) return "";
  if (!/^\d{13}[A-Z]$/.test(c)) return "La cédula tiene 13 números y una letra, por ejemplo 001-010190-0001A";
  const dd = +c.slice(3, 5), mm = +c.slice(5, 7), yy = +c.slice(7, 9);
  const dias = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mm < 1 || mm > 12 || dd < 1 || dd > dias[mm - 1]) return "La fecha de nacimiento dentro de la cédula no existe";
  const hoy = new Date();
  const anio = (yy <= hoy.getFullYear() % 100 ? 2000 : 1900) + yy;
  const nac = new Date(anio, mm - 1, dd);
  if (nac > hoy) return "La fecha de nacimiento de la cédula está en el futuro";
  if ((hoy - nac) / (365.25 * 86400000) < 16) return "La cédula solo se emite desde los 16 años";
  if (c.slice(9, 13) === "0000") return "El número consecutivo de la cédula no puede ser 0000";
  if (c[13] !== LETRAS_CEDULA[Number(BigInt(c.slice(0, 13)) % 23n)]) return "La letra final no corresponde a los números: revise la cédula";
  return "";
}
export function errTelefono(v) {
  const d = String(v ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.length !== 8) return "El teléfono nicaragüense tiene 8 números";
  if (!/^[2578]/.test(d)) return "Debe empezar con 2 (convencional) o con 5, 7 u 8 (celular)";
  if (/^2[01]/.test(d) || /(\d)\1{5,}/.test(d) || "0123456789012".includes(d)) return "Ese número no parece real";
  return "";
}
export const errCorreo = (v) => (!v || /^[a-z0-9]+([._+-][a-z0-9]+)*@([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,10}$/i.test(v) ? "" : "Escribe un correo válido, por ejemplo nombre@dominio.com");
export function errNombre(v, min = 2) {
  const t = String(v ?? "").trim();
  if (!t) return "";
  const p = t.split(/\s+/);
  if (p.length < min) return "Escribe nombre y apellido";
  if (p.some((x) => x.length < 2 && !/^(y|e)$/i.test(x))) return "Hay una palabra demasiado corta";
  if (p.some((x) => !/[aeiouyáéíóúü]/i.test(x) && !/^(de|del|la|las|los)$/i.test(x)) || /([^\d\s.])\1{2,}/i.test(t)) return "El nombre parece mal escrito";
  return "";
}
export const errDireccion = (v) => { const t = String(v ?? "").trim(); if (!t) return ""; if (t.length < 8) return "Escribe la dirección completa (barrio o colonia, calle, referencia)"; if (!new RegExp(`[${LETRA}]{3}`).test(t) || /([.,#/-])\1|[#/-]{2,}/.test(t) || /([^\d\s.])\1{2,}/i.test(t)) return "La dirección parece mal escrita"; return ""; };
export const errRuc = (v) => (!v || (/^([A-Z]\d{13}|\d{13}[A-Z0-9])$/.test(v)) ? "" : "El RUC tiene 14 caracteres: una letra J seguida de 13 números");

// Solución de un reclamo: una explicación de verdad (igual que la revisa el servidor).
export function errSolucion(v) {
  const t = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "Escribe la solución que se le dio al cliente";
  if (t.length < 8) return "Explica un poco más (mínimo 8 caracteres)";
  if (t.length > 500) return "No puede pasar de 500 caracteres";
  if (/([^\d\s.])\1{2,}/i.test(t) || t.split(" ").filter((p) => /[a-záéíóúüñ]{2}/i.test(p)).length < 2 || !/[aeiouáéíóú]/i.test(t)) return "Parece mal escrito: usa palabras completas";
  return "";
}
