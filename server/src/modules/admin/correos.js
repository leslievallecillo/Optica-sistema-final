import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { permitir, auditar } from "../../middleware/auth.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { enviarCorreo } from "../../utils/mail.js";

export const correos = Router();

// El destinatario sale siempre del registro: desde aquí no se puede escribir a una dirección cualquiera.
const CLIENTE = "COALESCE(c.nombre_completo, c.razon_social) AS nombre, c.correo";
const DE = {
  venta: ["ventas", `SELECT ${CLIENTE} FROM ventas v JOIN clientes c ON c.id = v.cliente_id WHERE v.id = $1`],
  cotizacion: ["ventas", `SELECT ${CLIENTE} FROM cotizaciones q JOIN clientes c ON c.id = q.cliente_id WHERE q.id = $1`],
  orden: ["entregas", `SELECT ${CLIENTE} FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id JOIN ventas v ON v.id = i.venta_id JOIN clientes c ON c.id = v.cliente_id WHERE o.id = $1`],
  cita: ["citas", `SELECT ${CLIENTE} FROM citas t JOIN clientes c ON c.id = t.cliente_id WHERE t.id = $1`],
  renovacion: ["inicio", `SELECT ${CLIENTE} FROM expedientes e JOIN clientes c ON c.id = e.cliente_id WHERE e.id = $1`],
};
const esquema = z.object({
  de: z.enum(Object.keys(DE)),
  id: z.coerce.number().int().positive(),
  asunto: z.string().trim().min(3).max(120).regex(/^[^\r\n]+$/),
  mensaje: z.string().trim().min(10).max(4000),
});

correos.post("/", asyncHandler(async (req, res, next) => {
  const d = esquema.parse(req.body);
  const [modulo, sql] = DE[d.de];
  await new Promise((ok, mal) => permitir(modulo)(req, res, (e) => (e ? mal(e) : ok())));
  const c = (await query(sql, [d.id])).rows[0];
  if (!c) throw new HttpError(404, "No hay un cliente registrado en este documento");
  if (!c.correo) throw new HttpError(400, `${c.nombre} no tiene correo registrado. Agrégalo en su ficha de cliente.`);
  let enviado = false;
  try { enviado = await enviarCorreo({ para: c.correo, asunto: d.asunto, texto: d.mensaje }); }
  catch (e) { console.error("correo:", e.message); throw new HttpError(502, "El servidor de correo rechazó el envío. Revisa la contraseña de aplicación."); }
  if (!enviado) throw new HttpError(503, "El envío de correos aún no está configurado.");
  await auditar(req, "enviar_correo", d.de, d.id);
  res.json({ data: { correo: c.correo } });
}));
