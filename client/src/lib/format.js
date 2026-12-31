const nf = new Intl.NumberFormat("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfInt = new Intl.NumberFormat("es-NI", { maximumFractionDigits: 0 });

// Moneda del negocio: córdobas (C$).
export const money = (n) => `C$ ${nf.format(n ?? 0)}`;
export const formatPrice = (n) => (n == null ? null : `C$ ${Number.isInteger(n) ? nfInt.format(n) : nf.format(n)}`);

export const GENDERS = { mujer: "Mujer", hombre: "Hombre", unisex: "Unisex", ninos: "Niños" };

// "ECO.MOMENT" -> "Eco.Moment"; "TR-90 NIÑO" -> "TR-90 Niño"; "CM093" -> "CM093"
export const prettyModel = (s = "") =>
  s.replace(/[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+/g, (w) => (/\d/.test(w) || w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()));

// Fechas AAAA-MM-DD (sin zona horaria)
export const fmtDate = (iso) => {
  if (!iso) return "";
  if (String(iso).length > 10) iso = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date(iso));   // fecha con hora: el día de Managua
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-NI", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
export const fmtDateLong = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-NI", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};
export const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date());
