import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { asegurarUsuarioPrueba } from "./db/usuario-prueba.js";
import { migrate } from "./db/migrate.js";

const server = createApp().listen(env.port, () => {
  console.log(`API de Óptica 2020 en http://localhost:${env.port}/api  (${env.nodeEnv})`);
  // Aplica las migraciones pendientes al arrancar (por ejemplo, la de sesiones) y luego prepara el usuario de prueba.
  migrate().catch((e) => console.error("No se pudieron aplicar las migraciones:", e.message)).then(asegurarUsuarioPrueba);
});

const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
