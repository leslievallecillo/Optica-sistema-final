import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { enviarCorreo } from "../utils/mail.js";
import { textoOpc } from "../utils/http.js";
import { leerTienda } from "../utils/tienda.js";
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
const PUBLIC = { red_facebook: "facebook", red_instagram: "instagram", red_tiktok: "tiktok", mapa_embed: "mapEmbed", imagen_portada: "heroImage", imagen_nosotros: "aboutImage", logo_url: "logoUrl", negocio_nombre: "business_name", negocio_lema: "tagline", direccion: "address", ruc: "ruc", telefono: "phone", whatsapp: "whatsapp", correo: "email", horario: "hours", moneda_simbolo: "currency", mision: "mission", vision: "vision", compromiso: "commitment" };
content.get("/store", asyncHandler(async (req, res) => {
  const { rows } = await query("SELECT clave, valor FROM configuracion WHERE clave = ANY($1)", [[...Object.keys(PUBLIC), "tienda"]]);
  const data = Object.fromEntries(Object.values(PUBLIC).map((k) => [k, ""]));
  for (const r of rows) if (PUBLIC[r.clave]) data[PUBLIC[r.clave]] = r.valor;
  data.tienda = leerTienda(rows.find((r) => r.clave === "tienda")?.valor);
  res.json({ data });
}));

// Opciones de lente para "Arma tus lentes" en el catálogo.
content.get("/lentes", asyncHandler(async (req, res) => {
  const [tipos, materiales, tratamientos] = await Promise.all([
    query("SELECT codigo, nombre, precio_base::float AS precio FROM tipos_lente ORDER BY orden"),
    query("SELECT codigo, nombre, recargo::float AS precio FROM materiales_lente ORDER BY recargo, codigo"),
    query("SELECT id, nombre, precio::float FROM tratamientos ORDER BY orden"),
  ]);
  res.json({ data: { tipos: tipos.rows, materiales: materiales.rows, tratamientos: tratamientos.rows } });
}));

// "Rastrear mi pedido": hacen falta el número de la venta y el teléfono del cliente. No devuelve datos personales.
content.post("/seguimiento", asyncHandler(async (req, res) => {
  const d = z.object({ numero: z.string().trim().max(20), telefono: z.string().trim().max(20) }).parse(req.body);
  const n = d.numero.replace(/\D/g, ""), tel = d.telefono.replace(/\D/g, "").slice(-8);
  const v = n && tel.length === 8 && (await query(
    `SELECT v.id, v.numero, v.fecha, v.estado, (v.total - v.pagado)::float AS saldo FROM ventas v JOIN clientes c ON c.id = v.cliente_id
      WHERE v.numero = $1 AND right(regexp_replace(COALESCE(c.telefono,''), '[^0-9]', '', 'g'), 8) = $2`, [`VTA-${n.padStart(6, "0")}`, tel])).rows[0];
  if (!v) throw new HttpError(404, "No encontramos un pedido con ese número y teléfono");
  const { rows } = await query(
    `SELECT o.estado, o.fecha_estimada AS "fechaEstimada", o.fecha_entrega AS "fechaEntrega" FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id WHERE i.venta_id = $1 ORDER BY o.id`, [v.id]);
  res.json({ data: { numero: v.numero, fecha: v.fecha, anulado: v.estado === "anulada", saldo: v.estado === "anulada" ? 0 : v.saldo, lentes: rows } });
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
  // Aviso al correo del sistema, sin detener la respuesta si el correo falla.
  if (process.env.SMTP_USER) enviarCorreo({ para: process.env.SMTP_USER, asunto: `Mensaje del sitio web: ${asuntos[d.subject]}`,
    texto: `${d.name}\n${[d.phone, d.email].filter(Boolean).join(" · ")}\n\n${d.message}\n\nSe atiende en el sistema, en Mensajes del sitio.` }).catch((e) => console.error("correo:", e.message));
  res.status(201).json({ data: { id: rows[0].id } });
}));
