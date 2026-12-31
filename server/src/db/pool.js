import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { env } from "../config/env.js";

// Los NUMERIC/BIGINT llegan como número; los precios se guardan en céntimos (enteros).
pg.types.setTypeParser(20, (v) => Number(v));
// Las fechas (DATE) viajan como texto AAAA-MM-DD, sin conversiones de zona horaria.
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30_000,
  // "Hoy" es el día de Managua aunque el servidor use otra zona horaria (después de las 6 p. m. en UTC ya es mañana).
  onConnect: (c) => c.query("SET TIME ZONE 'America/Managua'"),
});

// Si PostgreSQL se reinicia, las conexiones en reposo fallan: se registra y el servidor sigue en pie.
pool.on("error", (e) => console.error("PostgreSQL:", e.message));

// Quién hace la petición en curso; la base lo usa para la auditoría (ver 006_auditoria.sql).
export const contexto = new AsyncLocalStorage();
const firmar = async (client) => {
  const c = contexto.getStore();
  if (c) await client.query("SELECT set_config('app.usuario', $1, true), set_config('app.ip', $2, true)", [c.usuario ? String(c.usuario) : "", c.ip ?? ""]);
};
const ESCRIBE = /^\s*(insert|update|delete)\b/i;

export const query = (text, params) => (contexto.getStore() && ESCRIBE.test(text) ? tx((c) => c.query(text, params)) : pool.query(text, params));

// Ejecuta fn dentro de una transacción (rollback automático ante cualquier error).
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await firmar(client);
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
