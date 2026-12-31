import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { normalizar, likePattern } from "../../utils/text.js";
import { paginacion, metaPaginas, id } from "../../utils/http.js";
import { codigoProducto, textoCorto, textoCortoReq, textoLibre, textoLibreReq, comoTexto } from "../../utils/validar.js";
import { permitir } from "../../middleware/auth.js";
import { subidaImagen } from "../../utils/upload.js";


export const inventario = Router();
inventario.use(permitir("inventario"));
const editar = permitir("inventario_editar");

const COLS = `p.id, p.codigo, p.modelo, c.slug AS "categoriaSlug", c.nombre AS categoria, p.color, p.material, p.forma, p.genero,
  p.descripcion, p.costo::float, p.precio_venta::float AS "precioVenta", p.stock, p.stock_minimo AS "stockMinimo",
  p.imagen_url AS "imagenUrl", p.publicado, p.activo, p.codigo_aro AS "codigoAro"`;

const productoSchema = z.object({
  codigo: codigoProducto,      // vacío al crear: se asigna solo, siguiendo la secuencia de su categoría
  codigoAro: codigoProducto,   // el que trae el lente de fábrica (opcional)
  modelo: textoCortoReq(120, "El modelo"),
  categoria: z.string().trim().min(1),
  color: textoCorto(40, "El color"), material: textoCorto(40, "El material"), forma: textoCorto(40, "La forma"),
  genero: z.preprocess((v) => v || null, z.enum(["mujer", "hombre", "unisex", "ninos"]).nullable()),   // "Sin definir" llega vacío
  descripcion: comoTexto(textoLibre(600, "La descripción")),
  costo: z.coerce.number().min(0).max(10000000).default(0),
  precioVenta: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(10000000).nullable()),
  stockMinimo: z.coerce.number().int().min(0).max(100000).default(0),
  publicado: z.boolean().default(true),
});

inventario.get("/categorias", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, slug, nombre FROM categorias_producto WHERE activo ORDER BY orden`);
  res.json({ data: rows });
}));

// Productos agotados o por debajo del mínimo, para las alertas.
inventario.get("/alertas", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT p.id, p.codigo, p.modelo, p.color, p.stock, p.stock_minimo AS "stockMinimo", p.imagen_url AS "imagenUrl", c.nombre AS categoria
    FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id WHERE p.activo AND p.stock <= p.stock_minimo
    ORDER BY (p.stock = 0) DESC, p.stock, p.modelo LIMIT 200`);
  res.json({ data: rows });
}));

// Listado y búsqueda (por modelo, código o color).
inventario.get("/productos", asyncHandler(async (req, res) => {
  const p = paginacion(req.query, 200);
  const f = z.object({ q: z.string().trim().max(80).optional(), categoria: z.string().max(40).optional(),
    bajoStock: z.enum(["1"]).optional(), inactivos: z.enum(["1"]).optional(), sinPrecio: z.enum(["1"]).optional(), conStock: z.enum(["1"]).optional() }).parse(req.query);
  const where = [f.inactivos ? "NOT p.activo" : "p.activo"]; const args = [];
  if (f.q) { args.push(likePattern(f.q)); where.push(`p.busqueda LIKE $${args.length}`); }
  if (f.categoria) { args.push(f.categoria); where.push(`c.slug = $${args.length}`); }
  if (f.bajoStock) where.push("p.stock <= p.stock_minimo");
  if (f.sinPrecio) where.push("p.precio_venta IS NULL");
  if (f.conStock) where.push("p.stock > 0");
  const w = where.join(" AND ");
  const [{ rows: [t] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n, COALESCE(sum(p.stock * p.costo),0)::float AS valor FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id WHERE ${w}`, args),
    query(`SELECT ${COLS} FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id WHERE ${w} ORDER BY p.modelo, p.codigo LIMIT ${p.limit} OFFSET ${p.offset}`, args),
  ]);
  res.json({ data: rows, meta: { ...metaPaginas(t.n, p), valorInventario: t.valor } });
}));

inventario.get("/productos/:id", asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id);
  const { rows } = await query(`SELECT ${COLS} FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id WHERE p.id = $1`, [pid]);
  if (!rows[0]) throw new HttpError(404, "Producto no encontrado");
  res.json({ data: rows[0] });
}));

// Alta de un producto que llega en una compra: entra con existencias en 0 y la compra las suma.
export const productoNuevoSchema = productoSchema.pick({ codigo: true, codigoAro: true, modelo: true, categoria: true, color: true, precioVenta: true });
// Siguiente código de la categoría: mismo prefijo que sus productos (AR-056) o sus dos primeras letras.
export async function siguienteCodigo(db, categoria) {
  const cat = (await db.query("SELECT id, slug FROM categorias_producto WHERE slug = $1", [categoria])).rows[0];
  if (!cat) throw new HttpError(400, "Categoría no válida");
  const usado = (await db.query(`SELECT substring(codigo from '^([A-Z]+)-[0-9]+$') AS p FROM productos WHERE categoria_id = $1 AND codigo ~ '^[A-Z]+-[0-9]+$'
    GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1`, [cat.id])).rows[0];
  const prefijo = usado?.p ?? cat.slug.replace(/[^a-z]/g, "").slice(0, 2).toUpperCase();
  const { n } = (await db.query(`SELECT COALESCE(max(substring(codigo from '[0-9]+$')::int), 0) + 1 AS n FROM productos WHERE codigo ~ ('^' || $1 || '-[0-9]{1,8}$')`, [prefijo])).rows[0];
  return `${prefijo}-${String(n).padStart(3, "0")}`;
}
// Dos altas a la vez no deben recibir el mismo número.
async function asignarCodigo(c, categoria) {
  await c.query("SELECT pg_advisory_xact_lock(hashtext('codigo-producto'))");
  return siguienteCodigo(c, categoria);
}
inventario.get("/siguiente-codigo", asyncHandler(async (req, res) => {
  res.json({ data: { codigo: await siguienteCodigo({ query }, String(req.query.categoria ?? "")) } });
}));

export async function crearProducto(c, d, costo) {
  const cat = (await c.query("SELECT id FROM categorias_producto WHERE slug = $1", [d.categoria])).rows[0];
  if (!cat) throw new HttpError(400, "Categoría no válida");
  d.codigo ??= await asignarCodigo(c, d.categoria);
  try {
    return (await c.query(`INSERT INTO productos (codigo,modelo,categoria_id,color,costo,precio_venta,descripcion,busqueda,codigo_aro)
      VALUES ($1,$2,$3,$4,$5,$6,'',$7,$8) RETURNING id`, [d.codigo, d.modelo, cat.id, d.color, costo, d.precioVenta, normalizar(d.codigo, d.modelo, d.color, d.codigoAro), d.codigoAro ?? null])).rows[0].id;
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, `Ya existe un producto con el código ${d.codigo}`);
    throw e;
  }
}

async function guardar(req, pid) {
  const d = productoSchema.parse(req.body);
  const cat = (await query("SELECT id FROM categorias_producto WHERE slug = $1", [d.categoria])).rows[0];
  if (!cat) throw new HttpError(400, "Categoría no válida");
  try {
    return await tx(async (c) => {
      if (pid) d.codigo ??= (await c.query("SELECT codigo FROM productos WHERE id = $1", [pid])).rows[0]?.codigo;
      else d.codigo ??= await asignarCodigo(c, d.categoria);
      const args = [d.codigo, d.modelo, cat.id, d.color, d.material, d.forma, d.genero, d.descripcion, d.costo, d.precioVenta, d.stockMinimo, d.publicado,
        normalizar(d.codigo, d.modelo, d.color, d.codigoAro), d.codigoAro ?? null];
      if (pid) {
        const r = await c.query(`UPDATE productos SET codigo=$1,modelo=$2,categoria_id=$3,color=$4,material=$5,forma=$6,genero=$7,descripcion=$8,costo=$9,
          precio_venta=$10,stock_minimo=$11,publicado=$12,busqueda=$13,codigo_aro=$14,actualizado_en=now() WHERE id=$15 RETURNING id`, [...args, pid]);
        if (!r.rowCount) throw new HttpError(404, "Producto no encontrado");
        return pid;
      }
      return (await c.query(`INSERT INTO productos (codigo,modelo,categoria_id,color,material,forma,genero,descripcion,costo,precio_venta,stock_minimo,publicado,busqueda,codigo_aro)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`, args)).rows[0].id;
    });
  } catch (e) {
    if (e.code === "23505") throw new HttpError(409, "Ya existe un producto con ese código");
    throw e;
  }
}

inventario.post("/productos", editar, asyncHandler(async (req, res) => {
  const pid = await guardar(req, null);
  res.status(201).json({ data: { id: pid } });
}));
inventario.put("/productos/:id", editar, asyncHandler(async (req, res) => {
  const pid = await guardar(req, id.parse(req.params.id));
  res.json({ data: { id: pid } });
}));
inventario.delete("/productos/:id", editar, asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id);
  const r = await query("UPDATE productos SET activo = false WHERE id = $1 AND activo", [pid]);
  if (!r.rowCount) throw new HttpError(404, "Producto no encontrado");
  res.json({ data: { ok: true } });
}));

inventario.post("/productos/:id/activar", editar, asyncHandler(async (req, res) => {
  const r = await query("UPDATE productos SET activo = true WHERE id = $1 AND NOT activo", [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Producto no encontrado");
  res.json({ data: { ok: true } });
}));

// Kardex del producto
inventario.get("/productos/:id/kardex", asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id);
  const { rows } = await query(
    `SELECT m.id, m.tipo, m.cantidad, m.costo_unitario::float AS "costoUnitario", m.nota, m.creado_en AS "creadoEn",
            u.nombres || ' ' || u.apellidos AS usuario
     FROM movimientos_inventario m LEFT JOIN usuarios u ON u.id = m.usuario_id
     WHERE m.producto_id = $1 ORDER BY m.creado_en DESC, m.id DESC LIMIT 100`, [pid]);
  res.json({ data: rows });
}));

// Ajuste manual de existencias (conteo físico, merma, etc.)
inventario.post("/productos/:id/ajuste", editar, asyncHandler(async (req, res) => {
  const pid = id.parse(req.params.id);
  const d = z.object({ cantidad: z.coerce.number().int().refine((n) => n !== 0, "La cantidad no puede ser 0"), nota: textoLibreReq(200, "La nota").refine((v) => v.length >= 3, "Explica el motivo") }).parse(req.body);
  await tx(async (c) => {
    try {
      await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,usuario_id,nota) VALUES ($1,'ajuste',$2,$3,$4)`, [pid, d.cantidad, req.user.id, d.nota]);
    } catch (e) { if (e.code === "23514") throw new HttpError(409, "El ajuste dejaría el stock en negativo"); throw e; }
  });
  res.json({ data: { ok: true } });
}));

// Imagen del producto (reemplaza la anterior). JPG, PNG o WebP de hasta 3 MB.
const upload = subidaImagen("productos");
inventario.post("/productos/:id/imagen", editar, upload.single("imagen"), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Selecciona una imagen");
  const pid = id.parse(req.params.id);
  const url = req.file.url;
  const r = await query("UPDATE productos SET imagen_url = $1, actualizado_en = now() WHERE id = $2", [url, pid]);
  if (!r.rowCount) throw new HttpError(404, "Producto no encontrado");
  res.json({ data: { imagenUrl: url } });
}));
