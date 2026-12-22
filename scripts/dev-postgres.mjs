// PostgreSQL real y embebido para desarrollo (sin instalar nada ni usar Docker).
// Uso: npm run dev:db   -> deja el servidor corriendo en el puerto 5433 con la base "optica2020".
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const dataDir = resolve(import.meta.dirname, "..", ".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "optica",
  password: "optica2020",
  port: 5433,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

const fresh = !existsSync(resolve(dataDir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("optica2020");
console.log("PostgreSQL listo en postgresql://optica:optica2020@localhost:5433/optica2020");
console.log("Ctrl+C para detenerlo.");

const stop = async () => { await pg.stop(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
