import { pool } from "./pool.js";
import { env } from "../config/env.js";
if (env.isProd) { console.error("db:reset está bloqueado en producción"); process.exit(1); }
await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
console.log("Esquema vaciado. Ejecuta npm run db:setup");
await pool.end();
