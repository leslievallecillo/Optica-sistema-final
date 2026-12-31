const TZ = "America/Managua";
export const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());   // AAAA-MM-DD
export const horaActual = () => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date());   // HH:MM
export const diaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();   // 0 domingo … 6 sábado

// Horario de atención: lunes a viernes 9:00–18:00, sábado 9:00–15:00. Turnos de 30 minutos.
export function turnosDelDia(iso) {
  const d = diaSemana(iso);
  if (d === 0) return [];
  const fin = d === 6 ? 15 : 18;
  const out = [];
  for (let m = 9 * 60; m < fin * 60; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return out;
}
