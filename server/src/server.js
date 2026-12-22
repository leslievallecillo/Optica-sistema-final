import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";

const server = createApp().listen(env.port, () => {
  console.log(`API de Óptica 2020 en http://localhost:${env.port}/api  (${env.nodeEnv})`);
});

const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
