// Validaciones de datos para Nicaragua. Cada función devuelve un esquema zod que también normaliza el valor.
import { z } from "zod";
import { municipalities } from "./municipios-ni.js";

const LETRAS_CEDULA = "ABCDEFGHJKLMNPQRSTUVWXY";   // 23 letras; la final es (número de 13 dígitos mod 23)
const LETRA = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ";
const VOCAL = /[aeiouyáéíóúü]/i;
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "e"]);

export const opcional = (esquema) => z.preprocess((v) => { const t = typeof v === "string" ? v.trim() : v; return t === "" || t == null ? undefined : t; }, esquema.optional()).transform((v) => v ?? null);
const limpiar = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
const repetido = (s) => /([^\d\s.])\1{2,}/i.test(s);    // tres iguales seguidas: "aaa", "!!!" (1000 y los puntos suspensivos sí valen)

// ───── Cédula ─────
export function revisarCedula(texto, { hoy = new Date() } = {}) {
  const c = String(texto ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (!/^\d{13}[A-Z]$/.test(c)) return { ok: false, error: "La cédula tiene 13 números y una letra, por ejemplo 001-010190-0001A" };
  const muni = municipalities[c.slice(0, 3)];
  if (!muni) return { ok: false, error: "Los 3 primeros números no corresponden a ningún municipio de Nicaragua" };
  const dd = Number(c.slice(3, 5)), mm = Number(c.slice(5, 7)), yy = Number(c.slice(7, 9));
  const diasMes = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];      // la cédula admite 29 de febrero sin revisar el año completo
  if (mm < 1 || mm > 12 || dd < 1 || dd > diasMes[mm - 1]) return { ok: false, error: "La fecha de nacimiento dentro de la cédula no existe" };
  const yHoy = hoy.getFullYear() % 100;
  const anio = (yy <= yHoy ? 2000 : 1900) + yy;
  const nacimiento = new Date(anio, mm - 1, dd);
  if (nacimiento.getMonth() !== mm - 1) return { ok: false, error: "La fecha de nacimiento dentro de la cédula no existe" };
  if (nacimiento > hoy) return { ok: false, error: "La fecha de nacimiento de la cédula está en el futuro" };
  const edad = (hoy - nacimiento) / (365.25 * 86400000);
  if (edad < 16) return { ok: false, error: "La cédula solo se emite desde los 16 años" };
  if (edad > 115) return { ok: false, error: "La fecha de nacimiento de la cédula no es creíble" };
  if (c.slice(9, 13) === "0000") return { ok: false, error: "El número consecutivo de la cédula no puede ser 0000" };
  const esperada = LETRAS_CEDULA[Number(BigInt(c.slice(0, 13)) % 23n)];
  if (c[13] !== esperada) return { ok: false, error: "La letra final no corresponde a los números: revise la cédula" };
  return { ok: true, valor: `${c.slice(0, 3)}-${c.slice(3, 9)}-${c.slice(9, 13)}${c[13]}`, municipio: muni.municipality, departamento: muni.department, nacimiento: nacimiento.toISOString().slice(0, 10) };
}
export const cedulaNI = opcional(z.string().superRefine((v, ctx) => { const r = revisarCedula(v); if (!r.ok) ctx.addIssue({ code: "custom", message: r.error }); }).transform((v) => revisarCedula(v).valor));

// ───── Teléfono ─────
// Plan de numeración: 8 dígitos. Fijos empiezan con 2; móviles con 5, 7 u 8.
export function revisarTelefono(texto) {
  let d = String(texto ?? "").replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(d)) return { ok: false, error: "El teléfono solo puede tener números (y +505 al inicio)" };
  d = d.replace(/^\+?505(?=\d{8}$)/, "");
  if (d.length !== 8) return { ok: false, error: "El teléfono nicaragüense tiene 8 números" };
  if (!/^[2578]/.test(d)) return { ok: false, error: "Un teléfono de Nicaragua empieza con 2 (convencional) o con 5, 7 u 8 (celular)" };
  if (d[0] === "2" && /^2[01]/.test(d)) return { ok: false, error: "Ese número convencional no existe en Nicaragua" };
  if (/^(\d)\1{7}$/.test(d) || "0123456789012".includes(d) || "9876543210987".includes(d)) return { ok: false, error: "Ese número no parece real" };
  if (/(\d)\1{5,}/.test(d)) return { ok: false, error: "Ese número no parece real" };
  return { ok: true, valor: `${d.slice(0, 4)}-${d.slice(4)}`, tipo: d[0] === "2" ? "convencional" : "celular" };
}
export const telefonoNI = opcional(z.string().superRefine((v, ctx) => { const r = revisarTelefono(v); if (!r.ok) ctx.addIssue({ code: "custom", message: r.error }); }).transform((v) => revisarTelefono(v).valor));

// ───── Correo ─────
export const correoValido = opcional(z.string().max(120, "El correo es demasiado largo").superRefine((v, ctx) => {
  const t = v.toLowerCase();
  if (!/^[a-z0-9]+([._+-][a-z0-9]+)*@([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,10}$/.test(t)) ctx.addIssue({ code: "custom", message: "Escribe un correo válido, por ejemplo nombre@dominio.com" });
}).transform((v) => v.toLowerCase()));

// ───── Nombres de personas ─────
function titulo(s) {
  return s.toLowerCase().split(" ").map((w, i) => (i > 0 && PARTICULAS.has(w) ? w : w.replace(new RegExp(`(^|['])([${LETRA}])`, "g"), (_, a, b) => a + b.toUpperCase()))).join(" ");
}
export const nombrePersona = ({ min = 2, max = 120, etiqueta = "El nombre" } = {}) => z.string().transform(limpiar).superRefine((v, ctx) => {
  const mal = (message) => ctx.addIssue({ code: "custom", message });
  if (!new RegExp(`^[${LETRA}]+(?:[ '][${LETRA}]+)*$`).test(v)) return mal(`${etiqueta} solo puede llevar letras, con un espacio entre palabras`);
  const palabras = v.split(" ");
  if (palabras.length < min) return mal(min > 1 ? `${etiqueta} debe tener nombre y apellido` : `${etiqueta} es muy corto`);
  if (v.length > max) return mal(`${etiqueta} es demasiado largo`);
  if (palabras.some((p) => p.length < 2 && !PARTICULAS.has(p.toLowerCase())) || palabras.some((p) => p.length > 24)) return mal(`${etiqueta} tiene una palabra que no es válida`);
  if (palabras.some((p) => !PARTICULAS.has(p.toLowerCase()) && !VOCAL.test(p)) || repetido(v)) return mal(`${etiqueta} parece mal escrito`);
}).transform(titulo);
export const nombreOpc = (o) => opcional(nombrePersona(o));

// ───── Empresas, direcciones y textos ─────
export const nombreEmpresa = z.string().transform(limpiar).superRefine((v, ctx) => {
  if (v.length < 2 || v.length > 120) return ctx.addIssue({ code: "custom", message: "El nombre de la empresa debe tener entre 2 y 120 caracteres" });
  if (!new RegExp(`^[${LETRA}0-9]+(?:[ ][${LETRA}0-9&.,'-]+)*$`).test(v) || !new RegExp(`[${LETRA}]`).test(v) || /[&.,'-]{2,}/.test(v) || repetido(v))
    ctx.addIssue({ code: "custom", message: "El nombre de la empresa solo puede llevar letras, números y los signos . , & - '" });
});
export const direccion = opcional(z.string().transform(limpiar).superRefine((v, ctx) => {
  const mal = (message) => ctx.addIssue({ code: "custom", message });
  if (v.length < 8) return mal("Escribe la dirección completa (barrio o colonia, calle, referencia)");
  if (v.length > 200) return mal("La dirección es demasiado larga");
  if (!new RegExp(`^[${LETRA}0-9][${LETRA}0-9 .,#°º/-]*$`).test(v)) return mal("La dirección solo puede llevar letras, números y los signos . , # - /");
  if (!new RegExp(`[${LETRA}]{3}`).test(v) || /([.,#/-])\1|[#/-]{2,}/.test(v) || repetido(v)) return mal("La dirección parece mal escrita");
}));
// Texto libre de uso general (motivos, notas, conceptos): letras, números y puntuación común, sin símbolos raros.
export const textoLibre = (max = 200, etiqueta = "El texto") => opcional(z.string().transform(limpiar).superRefine((v, ctx) => {
  const mal = (message) => ctx.addIssue({ code: "custom", message });
  if (v.length > max) return mal(`${etiqueta} no puede pasar de ${max} caracteres`);
  if (!new RegExp(`^[${LETRA}0-9¿¡("'#$+-][${LETRA}0-9 .,;:()#%/¿?¡!"'&+$°º_@-]*$`).test(v)) return mal(`${etiqueta} tiene símbolos que no se aceptan`);
  if (!new RegExp(`[${LETRA}]{2}`).test(v) || repetido(v)) return mal(`${etiqueta} parece mal escrito`);
}));
// Datos cortos de un producto y etiquetas del catálogo: "J Y L", "B52", "1001", "Negro/Dorado", "2x1", "-15 %".
export const textoCorto = (max = 40, etiqueta = "El dato") => opcional(z.string().transform(limpiar).superRefine((v, ctx) => {
  const mal = (message) => ctx.addIssue({ code: "custom", message });
  if (v.length > max) return mal(`${etiqueta} no puede pasar de ${max} caracteres`);
  if (!new RegExp(`^[${LETRA}0-9 .,()#%/&+'"°-]+$`).test(v)) return mal(`${etiqueta} tiene símbolos que no se aceptan`);
  if (!new RegExp(`[${LETRA}0-9]`).test(v)) return mal(`${etiqueta} debe llevar letras o números`);
}));
export const textoCortoReq = (max = 40, etiqueta = "El dato") => textoCorto(max, etiqueta).refine((v) => v != null, `${etiqueta} es obligatorio`);
export const textoLibreReq = (max = 200, etiqueta = "El texto") => textoLibre(max, etiqueta).refine((v) => v != null, `${etiqueta} es obligatorio`);
// Observaciones: solo letras y un espacio entre palabras.
export const soloLetras = (max = 500, etiqueta = "El texto") => opcional(z.string().transform(limpiar).superRefine((v, ctx) => {
  const mal = (message) => ctx.addIssue({ code: "custom", message });
  if (v.length > max) return mal(`${etiqueta} no puede pasar de ${max} caracteres`);
  if (!new RegExp(`^[${LETRA}]+(?: [${LETRA}]+)*$`).test(v)) return mal(`${etiqueta} debe llevar solo letras, con un espacio entre cada palabra, sin números ni símbolos`);
  if (v.split(" ").some((p) => p.length > 30 || (p.length > 3 && !VOCAL.test(p))) || repetido(v)) return mal(`${etiqueta} parece mal escrito`);
}));
// RUC nicaragüense: letra J (persona jurídica) o número de cédula + 13 dígitos, 14 caracteres en total.
export const rucNI = opcional(z.string().transform((v) => v.toUpperCase().replace(/[\s-]/g, "")).superRefine((v, ctx) => {
  if (!/^([A-Z]\d{13}|\d{13}[A-Z0-9])$/.test(v)) ctx.addIssue({ code: "custom", message: "El RUC tiene 14 caracteres: una letra J seguida de 13 números" });
}));
export const codigoProducto = opcional(z.string().transform((v) => v.toUpperCase().replace(/\s+/g, "")).refine((v) => /^[A-Z0-9][A-Z0-9-]{1,29}$/.test(v), "El código solo puede llevar letras, números y guion"));
export const comoTexto = (esquema) => esquema.transform((v) => v ?? "");
export const textoReq = (esquema, msg) => esquema.refine((v) => v != null, msg);
export const avPrisma = opcional(z.string().transform(limpiar).refine((v) => /^[A-Za-z0-9 ./+-]{1,20}$/.test(v), "Solo letras, números y los signos . / + -"));
