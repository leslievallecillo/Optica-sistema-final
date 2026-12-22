import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { paginacion, metaPaginas, fechaISO, id } from "../../utils/http.js";
import { permitir, auditar } from "../../middleware/auth.js";
import { textoLibreReq } from "../../utils/validar.js";

// Ingresos, egresos y utilidad de la óptica. Todo sale de los cobros, compras y gastos ya registrados.
export const contabilidad = Router();
contabilidad.use(permitir("contabilidad"));

export const CATEGORIAS_GASTO = ["alquiler", "servicios", "salarios", "transporte", "publicidad", "mantenimiento", "impuestos", "otros"];
const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const hoyISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Managua" });
const rango = z.object({ desde: fechaISO.optional(), hasta: fechaISO.optional() }).transform((d) => {
  const hasta = d.hasta ?? hoyISO();
  return { desde: d.desde ?? `${hasta.slice(0, 4)}-01-01`, hasta };
}).refine((d) => d.desde <= d.hasta, { message: "La fecha inicial no puede ser mayor que la final" });

// Resumen: ingresos (lo cobrado), egresos (compras y gastos) y utilidad (ingresos menos egresos), por mes y en total.
contabilidad.get("/resumen", asyncHandler(async (req, res) => {
  const { desde, hasta } = rango.parse(req.query);
  const a = [desde, hasta];
  const [cobros, compras, gastos, serie] = await Promise.all([
    query(`SELECT COALESCE(sum(p.monto), 0)::float AS monto, count(*)::int AS n FROM pagos p JOIN ventas v ON v.id = p.venta_id WHERE NOT p.anulado AND p.fecha BETWEEN $1 AND $2`, a),
    query(`SELECT COALESCE(sum(total), 0)::float AS monto FROM compras WHERE estado = 'registrada' AND fecha BETWEEN $1 AND $2`, a),
    query(`SELECT categoria, sum(monto)::float AS monto FROM gastos WHERE NOT anulado AND fecha BETWEEN $1 AND $2 GROUP BY categoria ORDER BY 2 DESC`, a),
    query(`WITH m AS (SELECT to_char(d, 'YYYY-MM') AS mes FROM generate_series(date_trunc('month', $1::date), date_trunc('month', $2::date), interval '1 month') d)
           SELECT m.mes,
             COALESCE((SELECT sum(p.monto) FROM pagos p JOIN ventas v ON v.id = p.venta_id WHERE NOT p.anulado AND to_char(p.fecha, 'YYYY-MM') = m.mes AND p.fecha BETWEEN $1 AND $2), 0)::float AS ingresos,
             COALESCE((SELECT sum(c.total) FROM compras c WHERE c.estado = 'registrada' AND to_char(c.fecha, 'YYYY-MM') = m.mes AND c.fecha BETWEEN $1 AND $2), 0)::float AS compras,
             COALESCE((SELECT sum(g.monto) FROM gastos g WHERE NOT g.anulado AND to_char(g.fecha, 'YYYY-MM') = m.mes AND g.fecha BETWEEN $1 AND $2), 0)::float AS gastos
           FROM m ORDER BY m.mes LIMIT 60`, a),
  ]);
  const totalGastos = r2(gastos.rows.reduce((t, g) => t + g.monto, 0));
  const ingresos = r2(cobros.rows[0].monto), comprasMonto = r2(compras.rows[0].monto);
  const egresos = r2(comprasMonto + totalGastos);
  res.json({ data: { desde, hasta, ingresos, egresos, compras: comprasMonto, gastos: totalGastos, utilidad: r2(ingresos - egresos),
    margen: ingresos ? r2(((ingresos - egresos) / ingresos) * 100) : 0, porCategoria: gastos.rows, serie: serie.rows.map((x) => ({ ...x, utilidad: r2(x.ingresos - x.compras - x.gastos) })) } });
}));

// Libro de movimientos: cobros (ingresos), compras y gastos (egresos).
contabilidad.get("/movimientos", asyncHandler(async (req, res) => {
  const p = paginacion(req.query, 100);
  const { desde, hasta } = rango.parse(req.query);
  const { tipo } = z.object({ tipo: z.enum(["ingreso", "egreso"]).optional() }).parse(req.query);
  const base = `
    SELECT 'ingreso'::text AS tipo, p.fecha, p.creado_en, ('Cobro ' || v.numero || ' · ' || COALESCE(c.razon_social, c.nombre_completo)) AS concepto,
           COALESCE(tp.nombre, '') AS forma, p.monto::float AS monto
      FROM pagos p JOIN ventas v ON v.id = p.venta_id JOIN clientes c ON c.id = v.cliente_id LEFT JOIN tipos_pago tp ON tp.id = p.tipo_pago_id
      WHERE NOT p.anulado AND p.fecha BETWEEN $1 AND $2
    UNION ALL
    SELECT 'egreso', cp.fecha, cp.creado_en, ('Compra ' || cp.numero || COALESCE(' · ' || pr.nombre, '')), '', cp.total::float
      FROM compras cp LEFT JOIN proveedores pr ON pr.id = cp.proveedor_id WHERE cp.estado = 'registrada' AND cp.fecha BETWEEN $1 AND $2
    UNION ALL
    SELECT 'egreso', g.fecha, g.creado_en, ('Gasto: ' || g.concepto), COALESCE(tp.nombre, ''), g.monto::float
      FROM gastos g LEFT JOIN tipos_pago tp ON tp.id = g.tipo_pago_id WHERE NOT g.anulado AND g.fecha BETWEEN $1 AND $2`;
  const args = [desde, hasta]; const filtro = tipo ? ` WHERE tipo = '${tipo === "ingreso" ? "ingreso" : "egreso"}'` : "";
  const [n, rows, tot] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM (${base}) m${filtro}`, args),
    query(`SELECT * FROM (${base}) m${filtro} ORDER BY fecha DESC, creado_en DESC LIMIT ${p.limit} OFFSET ${p.offset}`, args),
    query(`SELECT COALESCE(sum(monto) FILTER (WHERE tipo = 'ingreso'), 0)::float AS ingresos, COALESCE(sum(monto) FILTER (WHERE tipo = 'egreso'), 0)::float AS egresos FROM (${base}) m`, args),
  ]);
  res.json({ data: rows.rows, meta: { ...metaPaginas(n.rows[0].n, p), ...tot.rows[0], desde, hasta } });
}));

// Gastos del negocio (alquiler, servicios, salarios…).
const gastoSchema = z.object({
  fecha: fechaISO.optional(),
  categoria: z.enum(CATEGORIAS_GASTO),
  concepto: textoLibreReq(160, "El concepto"),
  monto: z.coerce.number({ invalid_type_error: "Monto no válido" }).positive("El monto debe ser mayor que cero").max(99999999),
  tipoPagoId: id.optional().nullable(),
});

contabilidad.get("/gastos", asyncHandler(async (req, res) => {
  const p = paginacion(req.query, 100);
  const { desde, hasta } = rango.parse(req.query);
  const [n, rows] = await Promise.all([
    query("SELECT count(*)::int AS n FROM gastos WHERE NOT anulado AND fecha BETWEEN $1 AND $2", [desde, hasta]),
    query(`SELECT g.id, g.fecha, g.categoria, g.concepto, g.monto::float, tp.nombre AS forma FROM gastos g LEFT JOIN tipos_pago tp ON tp.id = g.tipo_pago_id
           WHERE NOT g.anulado AND g.fecha BETWEEN $1 AND $2 ORDER BY g.fecha DESC, g.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, [desde, hasta]),
  ]);
  res.json({ data: rows.rows, meta: metaPaginas(n.rows[0].n, p) });
}));

contabilidad.post("/gastos", asyncHandler(async (req, res) => {
  const d = gastoSchema.parse(req.body);
  const hoy = hoyISO();
  if (d.fecha && d.fecha > hoy) throw new HttpError(400, "La fecha no puede ser futura");
  const r = await query("INSERT INTO gastos (fecha,categoria,concepto,monto,tipo_pago_id,usuario_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [d.fecha ?? hoy, d.categoria, d.concepto, d.monto, d.tipoPagoId ?? null, req.user.id]);
  await auditar(req, "crear", "gastos", r.rows[0].id, { monto: d.monto });
  res.status(201).json({ data: { id: r.rows[0].id } });
}));

contabilidad.delete("/gastos/:id", asyncHandler(async (req, res) => {
  const gid = id.parse(req.params.id);
  const r = await query("UPDATE gastos SET anulado = true WHERE id = $1 AND NOT anulado", [gid]);
  if (!r.rowCount) throw new HttpError(404, "Gasto no encontrado");
  await auditar(req, "anular", "gastos", gid);
  res.json({ data: { ok: true } });
}));
