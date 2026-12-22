import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { likePattern } from "../utils/text.js";

// Catálogo público: lee del mismo inventario que usa el sistema (solo productos activos y publicados).
export const catalog = Router();
catalog.use((req, res, next) => { res.set("Cache-Control", "public, max-age=30"); next(); });

const SELECT = `
  SELECT p.codigo AS slug, p.modelo AS name, p.descripcion AS description, p.material, p.forma AS shape, p.genero AS gender, p.color,
         p.precio_venta::float AS price, p.imagen_url AS "imageUrl", (p.stock > 0) AS "inStock",
         c.slug AS "categorySlug", c.nombre AS category
  FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id`;
const BASE = "p.activo AND p.publicado";

const listQuery = z.object({
  category: z.string().trim().max(60).optional(),
  shape: z.string().trim().max(40).optional(),
  material: z.string().trim().max(40).optional(),
  gender: z.enum(["mujer", "hombre", "unisex", "ninos"]).optional(),
  q: z.string().trim().max(80).optional(),
  max: z.coerce.number().int().min(0).optional(),
  inStock: z.enum(["true"]).optional(),
  sort: z.enum(["relevancia", "precio-asc", "precio-desc", "nombre", "recientes"]).default("relevancia"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});
const ORDER = {
  relevancia: "(p.stock > 0) DESC, p.modelo, p.codigo",
  "precio-asc": "p.precio_venta ASC NULLS LAST, p.modelo",
  "precio-desc": "p.precio_venta DESC NULLS LAST, p.modelo",
  nombre: "p.modelo, p.codigo",
  recientes: "p.creado_en DESC, p.id DESC",
};

catalog.get("/categories", asyncHandler(async (req, res) => {
  const { rows } = await query(`
    SELECT c.slug, c.nombre AS name, c.descripcion AS description, count(p.id)::int AS count
    FROM categorias_producto c LEFT JOIN productos p ON p.categoria_id = c.id AND p.activo AND p.publicado WHERE c.activo
    GROUP BY c.id HAVING count(p.id) > 0 ORDER BY c.orden`);
  res.json({ data: rows });
}));

catalog.get("/facets", asyncHandler(async (req, res) => {
  const [shapes, materials] = await Promise.all([
    query(`SELECT DISTINCT forma AS v FROM productos WHERE activo AND publicado AND forma IS NOT NULL ORDER BY 1`),
    query(`SELECT DISTINCT material AS v FROM productos WHERE activo AND publicado AND material IS NOT NULL ORDER BY 1`),
  ]);
  res.json({ data: { shapes: shapes.rows.map((r) => r.v), materials: materials.rows.map((r) => r.v) } });
}));

catalog.get("/products", asyncHandler(async (req, res) => {
  const f = listQuery.parse(req.query);
  const where = [BASE]; const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace("?", `$${params.length}`)); };
  if (f.category) add("c.slug = ?", f.category);
  if (f.shape) add("p.forma = ?", f.shape);
  if (f.material) add("p.material = ?", f.material);
  if (f.gender) add("(p.genero = ? OR p.genero = 'unisex')", f.gender);
  if (f.max !== undefined) add("p.precio_venta <= ?", f.max);
  if (f.inStock) where.push("p.stock > 0");
  if (f.q) add("p.busqueda LIKE ?", likePattern(f.q));
  const w = where.join(" AND ");
  const total = (await query(`SELECT count(*)::int AS n FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id WHERE ${w}`, params)).rows[0].n;
  const { rows } = await query(`${SELECT} WHERE ${w} ORDER BY ${ORDER[f.sort]} LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`, params);
  res.json({ data: rows, meta: { total, page: f.page, limit: f.limit, pages: Math.max(1, Math.ceil(total / f.limit)) } });
}));

catalog.get("/products/:slug", asyncHandler(async (req, res) => {
  const slug = z.string().trim().min(1).max(60).parse(req.params.slug);
  const { rows } = await query(`${SELECT} WHERE ${BASE} AND lower(p.codigo) = lower($1)`, [slug]);
  if (!rows[0]) throw new HttpError(404, "Producto no encontrado");
  const related = await query(`${SELECT} WHERE ${BASE} AND c.slug = $1 AND p.codigo <> $2 AND p.stock > 0 ORDER BY p.modelo LIMIT 3`, [rows[0].categorySlug, rows[0].slug]);
  res.json({ data: rows[0], related: related.rows });
}));
