import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool.js";
import { asyncHandler } from "../utils/httpError.js";
import { textoOpc } from "../utils/http.js";
import { nombrePersona, correoValido, telefonoNI, textoLibre } from "../utils/validar.js";

export const content = Router();

content.get("/services", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT slug, nombre AS name, resumen AS summary, detalle AS details, duracion_min AS "durationMin" FROM servicios WHERE activo ORDER BY orden`);
  res.json({ data: rows });
}));

// Catálogo web administrable: destacados, promociones y otros (con imagen).
content.get("/web-catalog", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id, seccion AS section, titulo AS title, descripcion AS description, precio AS price, etiqueta AS label, imagen_url AS "imageUrl"
     FROM catalogo_web WHERE activo ORDER BY orden, id DESC`);
  res.json({ data: rows.map((r) => ({ ...r, price: r.price == null ? null : Number(r.price) })) });
}));

// Solo claves públicas.
const PUBLIC = { red_facebook: "facebook", red_instagram: "instagram", red_tiktok: "tiktok", mapa_embed: "mapEmbed", imagen_portada: "heroImage", imagen_nosotros: "aboutImage", logo_url: "logoUrl", negocio_nombre: "business_name", negocio_lema: "tagline", direccion: "address", telefono: "phone", whatsapp: "whatsapp", correo: "email", horario: "hours", moneda_simbolo: "currency", mision: "mission", vision: "vision", compromiso: "commitment" };
content.get("/store", asyncHandler(async (req, res) => {
  const { rows } = await query("SELECT clave, valor FROM configuracion WHERE clave = ANY($1)", [Object.keys(PUBLIC)]);
  const data = Object.fromEntries(Object.values(PUBLIC).map((k) => [k, ""]));
  for (const r of rows) data[PUBLIC[r.clave]] = r.valor;
  res.json({ data });
}));

const inquirySchema = z.object({
  name: nombrePersona({ min: 1, max: 80, etiqueta: "Tu nombre" }),
  email: correoValido,
  phone: telefonoNI,
  subject: z.enum(["cita", "consulta", "producto", "otro"]).default("consulta"),
  message: textoLibre(1500, "El mensaje").refine((v) => v && v.length >= 10, "Cuéntanos un poco más (mínimo 10 caracteres)"),
  productSlug: textoOpc(60),
}).refine((d) => d.email || d.phone, { message: "Déjanos un correo o un teléfono para responderte", path: ["email"] });

content.post("/inquiries", asyncHandler(async (req, res) => {
  const d = inquirySchema.parse(req.body);
  const productId = d.productSlug ? (await query("SELECT id FROM productos WHERE codigo = $1", [d.productSlug])).rows[0]?.id ?? null : null;
  const asuntos = { cita: "Solicitud de cita", consulta: "Consulta", producto: "Consulta de producto", otro: "Otro" };
  const { rows } = await query(
    `INSERT INTO consultas_web (nombre,correo,telefono,asunto,mensaje,producto_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [d.name, d.email || null, d.phone || null, asuntos[d.subject], d.message, productId]);
  res.status(201).json({ data: { id: rows[0].id } });
}));
