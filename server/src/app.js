import "./config/zod-es.js";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import morgan from "morgan";
import { rateLimit } from "express-rate-limit";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./config/env.js";
import { query, contexto } from "./db/pool.js";
import { catalog } from "./modules/catalog.js";
import { content } from "./modules/content.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { auth } from "./modules/auth.js";
import { admin } from "./modules/admin/index.js";
import { UPLOADS } from "./utils/upload.js";
import { cargarSesion } from "./middleware/auth.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://accounts.google.com/gsi/client"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://api.fontshare.com", "https://accounts.google.com/gsi/style"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdn.fontshare.com"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https://accounts.google.com/gsi/"],
        objectSrc: ["'none'"],
        frameSrc: ["https://www.google.com", "https://accounts.google.com/gsi/"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },   // la ventana de Google
  }));
  app.use(compression());
  if (!env.isProd) app.use(morgan("dev"));
  app.use(cors({ origin: env.isProd ? false : env.clientOrigin, credentials: true }));
  app.use("/api/admin/exportar/excel", express.json({ limit: "3mb" }));   // el reporte completo viaja en el cuerpo
  app.use(express.json({ limit: "100kb" }));

  // Imágenes subidas de productos (se cachean en el navegador).
  app.use("/uploads", express.static(UPLOADS, { maxAge: "7d", index: false }));

  const api = express.Router();
  api.use(rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false }));
  api.use(cargarSesion);
  api.use((req, res, next) => contexto.run({ usuario: req.user?.id ?? null, ip: req.ip }, next));
  api.get("/health", async (req, res, next) => {
    try { await query("SELECT 1"); res.json({ status: "ok" }); } catch (e) { next(e); }
  });
  // Los envíos de formularios tienen un límite más estricto contra spam.
  api.use("/inquiries", rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false,
    message: { error: { message: "Demasiados envíos. Inténtalo de nuevo en unos minutos." } } }));
  api.use("/seguimiento", rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
    message: { error: { message: "Demasiadas consultas. Inténtalo de nuevo en unos minutos." } } }));
  api.use("/auth", auth);
  api.use("/admin", admin);
  api.use("/catalog", catalog);
  api.use("/", content);
  api.use(notFound);
  app.use("/api", api);

  // En producción el mismo servidor entrega el frontend compilado.
  const dist = resolve(fileURLToPath(new URL("../../client/dist", import.meta.url)));
  if (existsSync(dist)) {
    app.use(express.static(dist, { maxAge: "1h", index: false }));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(resolve(dist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
