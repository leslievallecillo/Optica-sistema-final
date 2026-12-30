import { ZodError } from "zod";
import { HttpError } from "../utils/httpError.js";
import { env } from "../config/env.js";

export const notFound = (req, res) =>
  res.status(404).json({ error: { message: "Recurso no encontrado" } });

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        message: "Datos inválidos",
        details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      },
    });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { message: err.message, details: err.details } });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: { message: "JSON mal formado" } });
  }
  // Datos que PostgreSQL rechaza (fecha imposible, número fuera de rango, texto muy largo): es culpa del dato, no del servidor.
  if (typeof err.code === "string" && (err.code.startsWith("22") || err.code === "23514")) {
    return res.status(400).json({ error: { message: "Alguno de los datos no es válido o está fuera de rango" } });
  }
  if (err.code === "23505") return res.status(409).json({ error: { message: "Ya existe un registro con esos datos" } });
  if (err.code === "23503") return res.status(409).json({ error: { message: "Ese registro está relacionado con otros y no se puede modificar así" } });
  // Sin base de datos no se guardó nada: hay que decirlo con claridad.
  if (["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "57P01", "57P03", "53300"].includes(err.code) || /Connection terminated|timeout exceeded when trying to connect/i.test(err.message ?? "")) {
    console.error("PostgreSQL no disponible:", err.message);
    return res.status(503).json({ error: { message: "No hay conexión con la base de datos. No se guardó ningún cambio; inténtalo de nuevo en un momento." } });
  }
  console.error(err);
  res.status(500).json({ error: { message: env.isProd ? "Error interno del servidor" : err.message } });
}
