import pg from "pg";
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
});

export const query = (text, params) => pool.query(text, params);

// Ejecuta fn dentro de una transacción (rollback automático ante cualquier error).
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
