import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { paginacion, metaPaginas, id } from "../../utils/http.js";
import { textoLibre } from "../../utils/validar.js";
import { likePattern } from "../../utils/text.js";
import { hoy } from "../../utils/fechas.js";
import { permitir } from "../../middleware/auth.js";
import { resumenLente } from "./ventas.js";

export const cotizaciones = Router();
cotizaciones.use(permitir("ventas"));

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const sumarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Estado que ve la persona: una vigente cuya fecha ya pasó está vencida.
const ESTADO = "CASE WHEN q.estado = 'vigente' AND q.valida_hasta < $1::date THEN 'vencida' ELSE q.estado END";

const schema = z.object({
  clienteId: id.optional().nullable(),
  clienteNombre: textoLibre(120, "El nombre"),
  telefono: z.string().trim().regex(/^(\d{4}-?\d{4})?$/, "El teléfono debe tener 8 números").optional().nullable(),
  expedienteId: id.optional().nullable(),
  lente: z.object({ tipo: z.string().max(40), materiales: z.array(z.string().max(40)).max(8).default([]), tratamientoId: id.optional().nullable() }).optional().nullable(),
  productos: z.array(z.object({ productoId: id, cantidad: z.coerce.number().int().min(1).max(100).default(1), precio: z.coerce.number().positive().max(99999999).optional() })).max(30).default([]),
  descuentoPct: z.coerce.number().min(0, "El descuento no puede ser negativo").max(100, "El descuento no puede pasar de 100 %").default(0),
  validezDias: z.coerce.number().int().min(1).max(90).default(15),
  nota: textoLibre(300, "La nota"),
});

// Los precios salen siempre de la base: del navegador solo se acepta el de un producto que aún no tiene precio.
async function armarLineas(c, d) {
  const items = [];
  if (d.expedienteId) {
    const e = await resumenLente(c, d.expedienteId);
    if (e.clienteId !== d.clienteId) throw new HttpError(400, "El expediente es de otro cliente");
    items.push({ tipo: "lente", expedienteId: e.expedienteId, descripcion: e.descripcion, detalle: `Para ${e.beneficiario}. Expediente ${e.numero}`, medidas: e.medidas, cantidad: 1, precio: e.precio });
  } else if (d.lente) {
    const t = (await c.query("SELECT nombre, precio_base::float AS precio FROM tipos_lente WHERE codigo = $1", [d.lente.tipo])).rows[0];
    if (!t) throw new HttpError(400, "El tipo de lente no existe");
    const mats = (await c.query("SELECT nombre, recargo::float FROM materiales_lente WHERE codigo = ANY($1) ORDER BY codigo", [d.lente.materiales])).rows;
    const tr = d.lente.tratamientoId ? (await c.query("SELECT nombre, precio::float FROM tratamientos WHERE id = $1", [d.lente.tratamientoId])).rows[0] : null;
    const precio = r2(t.precio + mats.reduce((s, m) => s + m.recargo, 0) + (tr?.precio ?? 0));
    items.push({ tipo: "lente", descripcion: `Lentes ${t.nombre}`, detalle: [...mats.map((m) => m.nombre), tr?.nombre].filter(Boolean).join(", "), cantidad: 1, precio, lente: d.lente });
  }
  for (const it of d.productos) {
    const p = (await c.query(
      `SELECT p.id, p.codigo, p.modelo, p.color, p.material, p.precio_venta::float AS precio, cat.slug FROM productos p JOIN categorias_producto cat ON cat.id = p.categoria_id WHERE p.id = $1 AND p.activo`,
      [it.productoId])).rows[0];
    if (!p) throw new HttpError(404, "Producto no encontrado");
    const precio = p.precio ?? it.precio;
    if (!precio) throw new HttpError(400, `Indica el precio de ${p.modelo} (aún no tiene precio de venta)`);
    items.push({ tipo: "producto", productoId: p.id, descripcion: `${p.slug === "aros" ? "Montura " : ""}${p.modelo}`,
      detalle: [`Código ${p.codigo}`, p.color, p.material].filter(Boolean).join(", "), cantidad: it.cantidad, precio });
  }
  if (!items.length) throw new HttpError(400, "Agrega un lente o un producto a la cotización");
  return items.map((i) => ({ ...i, subtotal: r2(i.precio * i.cantidad) }));
}

// Arma los valores de la cotización; sirve igual para crear y para modificar.
async function preparar(c, d) {
  let nombre = d.clienteNombre, telefono = d.telefono || null;
  if (d.clienteId) {
    const cli = (await c.query("SELECT COALESCE(nombre_completo, razon_social) AS nombre, telefono FROM clientes WHERE id = $1 AND activo", [d.clienteId])).rows[0];
    if (!cli) throw new HttpError(404, "Cliente no encontrado");
    nombre = cli.nombre; telefono = telefono || cli.telefono;
  }
  if (!nombre || nombre.length < 3) throw new HttpError(400, "Escribe el nombre de la persona a quien se cotiza");
  const items = await armarLineas(c, d);
  const subtotal = r2(items.reduce((s, i) => s + i.subtotal, 0));
  const descuento = r2((subtotal * d.descuentoPct) / 100);
  const fecha = hoy();
  return [fecha, sumarDias(fecha, d.validezDias), d.clienteId ?? null, nombre, telefono, JSON.stringify(items), subtotal, d.descuentoPct, descuento, r2(subtotal - descuento), d.nota ?? null];
}

cotizaciones.post("/", asyncHandler(async (req, res) => {
  const d = schema.parse(req.body);
  const out = await tx(async (c) => (await c.query(
    `INSERT INTO cotizaciones (fecha,valida_hasta,cliente_id,cliente_nombre,telefono,items,subtotal,descuento_pct,descuento,total,nota,usuario_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id, numero`, [...(await preparar(c, d)), req.user.id])).rows[0]);
  res.status(201).json({ data: out });
}));

// Modificar: conserva el número y recalcula con los precios actuales; la vigencia cuenta desde hoy.
cotizaciones.put("/:id", asyncHandler(async (req, res) => {
  const qid = id.parse(req.params.id);
  const d = schema.parse(req.body);
  const out = await tx(async (c) => {
    const q = (await c.query("SELECT estado FROM cotizaciones WHERE id = $1 FOR UPDATE", [qid])).rows[0];
    if (!q) throw new HttpError(404, "Cotización no encontrada");
    if (q.estado !== "vigente") throw new HttpError(409, "No se puede modificar una cotización vendida o anulada");
    return (await c.query(
      `UPDATE cotizaciones SET fecha=$1,valida_hasta=$2,cliente_id=$3,cliente_nombre=$4,telefono=$5,items=$6,subtotal=$7,descuento_pct=$8,descuento=$9,total=$10,nota=$11
        WHERE id=$12 RETURNING id, numero`, [...(await preparar(c, d)), qid])).rows[0];
  });
  res.json({ data: out });
}));

// Lo que necesita el formulario para modificar una cotización ya guardada.
cotizaciones.get("/:id/editar", asyncHandler(async (req, res) => {
  const q = (await query(`SELECT numero, estado, fecha, valida_hasta AS "validaHasta", cliente_id AS "clienteId", cliente_nombre AS nombre, telefono, items,
    descuento_pct::float AS "descuentoPct", nota FROM cotizaciones WHERE id = $1`, [id.parse(req.params.id)])).rows[0];
  if (!q) throw new HttpError(404, "Cotización no encontrada");
  const cliente = q.clienteId ? (await query(
    `SELECT id, COALESCE(nombre_completo, razon_social) AS nombre, telefono FROM clientes WHERE id = $1 AND activo`, [q.clienteId])).rows[0] ?? null : null;
  const li = q.items.find((i) => i.tipo === "lente");
  let lente = li?.lente ?? null;
  if (li && !li.expedienteId && !lente) {   // cotizaciones anteriores: se reconoce por los nombres
    const [t, m, tr] = await Promise.all([query("SELECT codigo, nombre FROM tipos_lente"), query("SELECT codigo, nombre FROM materiales_lente"), query("SELECT id, nombre FROM tratamientos")]);
    const partes = (li.detalle ?? "").split(", ");
    const tipo = t.rows.find((x) => `Lentes ${x.nombre}` === li.descripcion)?.codigo;
    if (tipo) lente = { tipo, materiales: m.rows.filter((x) => partes.includes(x.nombre)).map((x) => x.codigo), tratamientoId: tr.rows.find((x) => partes.includes(x.nombre))?.id ?? null };
  }
  const productos = [];
  for (const it of q.items.filter((i) => i.tipo === "producto")) {
    const p = (await query(`SELECT id, codigo, modelo, color, stock, precio_venta::float AS "precioVenta" FROM productos WHERE id = $1 AND activo`, [it.productoId])).rows[0];
    if (p) productos.push({ ...p, cantidad: it.cantidad, manual: p.precioVenta == null ? String(it.precio) : "" });
  }
  const dias = Math.round((new Date(q.validaHasta) - new Date(q.fecha)) / 86400000);
  res.json({ data: { numero: q.numero, estado: q.estado, cliente, nombre: q.nombre, telefono: q.telefono, expedienteId: li?.expedienteId ?? null, lente, productos, descuentoPct: q.descuentoPct, validezDias: dias, nota: q.nota } });
}));

cotizaciones.get("/", asyncHandler(async (req, res) => {
  const p = paginacion(req.query);
  const f = z.object({ q: z.string().trim().max(80).optional(), estado: z.enum(["vigente", "vencida", "convertida", "anulada"]).optional() }).parse(req.query);
  const where = ["TRUE"]; const args = [hoy()];
  if (f.q) { args.push(likePattern(f.q)); where.push(`(lower(translate(q.cliente_nombre, 'ÁÉÍÓÚÑáéíóúñ', 'AEIOUNaeioun')) LIKE $${args.length} OR lower(q.numero) LIKE $${args.length})`); }
  if (f.estado) { args.push(f.estado); where.push(`${ESTADO} = $${args.length}`); }
  const w = `$1::date IS NOT NULL AND ${where.join(" AND ")}`;
  const [n, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM cotizaciones q WHERE ${w}`, args),
    query(`SELECT q.id, q.numero, q.fecha, q.valida_hasta AS "validaHasta", q.cliente_nombre AS cliente, q.total::float, ${ESTADO} AS estado
             FROM cotizaciones q WHERE ${w} ORDER BY q.fecha DESC, q.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, args),
  ]);
  res.json({ data: rows, meta: metaPaginas(n.rows[0].n, p) });
}));

cotizaciones.get("/:id", asyncHandler(async (req, res) => {
  const q = (await query(
    `SELECT q.id, q.numero, q.fecha, q.valida_hasta AS "validaHasta", q.cliente_id AS "clienteId", q.cliente_nombre AS cliente, q.telefono, q.items,
            q.subtotal::float, q.descuento_pct::float AS "descuentoPct", q.descuento::float, q.total::float, q.nota, q.venta_id AS "ventaId",
            u.nombres || ' ' || u.apellidos AS vendedor, ${ESTADO} AS estado
       FROM cotizaciones q LEFT JOIN usuarios u ON u.id = q.usuario_id WHERE q.id = $2`, [hoy(), id.parse(req.params.id)])).rows[0];
  if (!q) throw new HttpError(404, "Cotización no encontrada");
  res.json({ data: q });
}));

cotizaciones.post("/:id/anular", asyncHandler(async (req, res) => {
  const qid = id.parse(req.params.id);
  await tx(async (c) => {
    const r = await c.query("UPDATE cotizaciones SET estado = 'anulada' WHERE id = $1 AND estado = 'vigente'", [qid]);
    if (!r.rowCount) throw new HttpError(409, "Solo se puede anular una cotización que no se haya vendido ni anulado");
  });
  res.json({ data: { ok: true } });
}));

cotizaciones.post("/:id/activar", asyncHandler(async (req, res) => {
  const r = await query("UPDATE cotizaciones SET estado = 'vigente' WHERE id = $1 AND estado = 'anulada'", [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(409, "La cotización no está anulada");
  res.json({ data: { ok: true } });
}));
