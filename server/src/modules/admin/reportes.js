import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler } from "../../utils/httpError.js";
import { fechaISO, id } from "../../utils/http.js";
import { permitir } from "../../middleware/auth.js";
import { hoy } from "../../utils/fechas.js";

// Reportes de gestión (administrador y gerente). Todos aceptan rango de fechas y devuelven filas + totales.
export const reportes = Router();
reportes.use(permitir("reportes"));

const rango = z.object({ desde: fechaISO.optional(), hasta: fechaISO.optional() });
function fechas(q) {
  const r = rango.parse(q);
  const hasta = r.hasta ?? hoy();
  const d = new Date(`${hasta}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 30);
  return { desde: r.desde ?? d.toISOString().slice(0, 10), hasta };
}

reportes.get("/ventas", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const estado = z.enum(["abierta", "pagada", "anulada"]).optional().parse(req.query.estado);
  const { rows } = await query(
    `SELECT v.id, v.numero, v.fecha, COALESCE(c.nombre_completo, c.razon_social) AS cliente, td.nombre AS documento, u.nombres || ' ' || u.apellidos AS vendedor,
            v.total::float, v.pagado::float, (v.total - v.pagado)::float AS saldo, v.estado
     FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN tipos_documento td ON td.id = v.tipo_documento_id LEFT JOIN usuarios u ON u.id = v.usuario_id
     WHERE v.fecha BETWEEN $1 AND $2 AND ($3::text IS NULL OR v.estado = $3) ORDER BY v.fecha DESC, v.id DESC LIMIT 2000`, [f.desde, f.hasta, estado ?? null]);
  const vivas = rows.filter((r) => r.estado !== "anulada");
  const sum = (k) => Math.round(vivas.reduce((s, r) => s + r[k], 0) * 100) / 100;
  res.json({ data: rows, meta: { ...f, totales: { cantidad: vivas.length, total: sum("total"), pagado: sum("pagado"), saldo: sum("saldo") } } });
}));

reportes.get("/compras", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const { rows } = await query(
    `SELECT c.id, c.numero, c.fecha, p.nombre AS proveedor, c.total::float, c.estado, (SELECT COALESCE(sum(cantidad),0)::int FROM compra_detalles d WHERE d.compra_id = c.id) AS unidades
     FROM compras c LEFT JOIN proveedores p ON p.id = c.proveedor_id WHERE c.fecha BETWEEN $1 AND $2 ORDER BY c.fecha DESC, c.id DESC LIMIT 2000`, [f.desde, f.hasta]);
  const vivas = rows.filter((r) => r.estado === "registrada");
  res.json({ data: rows, meta: { ...f, totales: { cantidad: vivas.length, unidades: vivas.reduce((s, r) => s + r.unidades, 0), total: Math.round(vivas.reduce((s, r) => s + r.total, 0) * 100) / 100 } } });
}));

reportes.get("/inventario", asyncHandler(async (req, res) => {
  const cat = z.string().max(60).optional().parse(req.query.categoria) || null;
  const bajo = req.query.bajoStock === "1";
  const { rows } = await query(
    `SELECT p.id, p.codigo, p.modelo, c.nombre AS categoria, p.color, p.stock, p.stock_minimo AS "stockMinimo", p.costo::float, p.precio_venta::float AS "precioVenta",
            (p.stock * p.costo)::float AS "valorCosto"
     FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id
     WHERE p.activo AND ($1::text IS NULL OR c.slug = $1) AND (NOT $2 OR (p.stock_minimo > 0 AND p.stock <= p.stock_minimo)) ORDER BY c.orden, p.modelo`, [cat, bajo]);
  res.json({ data: rows, meta: { totales: { productos: rows.length, unidades: rows.reduce((s, r) => s + r.stock, 0), valorCosto: Math.round(rows.reduce((s, r) => s + r.valorCosto, 0) * 100) / 100 } } });
}));

// Utilidades = ventas cobradas (sin anuladas) menos el costo de los productos vendidos (costo guardado al momento de la venta).
reportes.get("/utilidades", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const { rows } = await query(
    `SELECT v.id, v.numero, v.fecha, COALESCE(c.nombre_completo, c.razon_social) AS cliente, v.total::float AS ingreso,
            COALESCE(sum(i.cantidad * i.costo_unitario) FILTER (WHERE i.tipo = 'producto'), 0)::float AS costo
     FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN venta_items i ON i.venta_id = v.id
     WHERE v.estado <> 'anulada' AND v.fecha BETWEEN $1 AND $2 GROUP BY v.id, c.nombre_completo, c.razon_social ORDER BY v.fecha DESC, v.id DESC LIMIT 2000`, [f.desde, f.hasta]);
  const data = rows.map((r) => ({ ...r, utilidad: Math.round((r.ingreso - r.costo) * 100) / 100 }));
  const s = (k) => Math.round(data.reduce((a, r) => a + r[k], 0) * 100) / 100;
  res.json({ data, meta: { ...f, totales: { ingreso: s("ingreso"), costo: s("costo"), utilidad: s("utilidad") } } });
}));

// Kardex general: movimientos de todos los productos o de uno.
reportes.get("/kardex", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const pid = req.query.productoId ? id.parse(req.query.productoId) : null;
  const { rows } = await query(
    `SELECT m.id, m.creado_en AS "creadoEn", p.codigo, p.modelo, m.tipo, m.cantidad, m.nota, u.nombres || ' ' || u.apellidos AS usuario
     FROM movimientos_inventario m JOIN productos p ON p.id = m.producto_id LEFT JOIN usuarios u ON u.id = m.usuario_id
     WHERE m.creado_en::date BETWEEN $1 AND $2 AND ($3::int IS NULL OR m.producto_id = $3) ORDER BY m.id DESC LIMIT 1000`, [f.desde, f.hasta, pid]);
  res.json({ data: rows, meta: f });
}));
