import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { fechaISO, id } from "../../utils/http.js";
import { textoLibre, textoLibreReq } from "../../utils/validar.js";
import { CATEGORIAS_GASTO } from "./contabilidad.js";
import { permitir } from "../../middleware/auth.js";

// Cuadre de caja diario: solo el dinero en efectivo (lo que se puede contar en la gaveta).
export const caja = Router();
caja.use(permitir("caja"));

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const hoyISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Managua" });
const monto = z.coerce.number().min(0, "El monto no puede ser negativo").max(99999999);
const puedeReabrir = (rol) => ["administrador", "gerente"].includes(rol);

// Lo que el sistema ya sabe de un día: cobros por forma de pago y gastos en efectivo.
async function movimientosDelDia(c, fecha) {
  const formas = (await c.query(
    `SELECT COALESCE(tp.nombre, 'Sin forma de pago') AS forma, sum(p.monto)::float AS monto, count(*)::int AS n
       FROM pagos p LEFT JOIN tipos_pago tp ON tp.id = p.tipo_pago_id
      WHERE NOT p.anulado AND p.fecha = $1 GROUP BY 1 ORDER BY 2 DESC`, [fecha])).rows;
  const gastos = (await c.query(
    `SELECT COALESCE(sum(g.monto), 0)::float AS monto FROM gastos g JOIN tipos_pago tp ON tp.id = g.tipo_pago_id
      WHERE NOT g.anulado AND g.fecha = $1 AND tp.nombre ILIKE '%efectivo%'`, [fecha])).rows[0].monto;
  const cobros = r2(formas.filter((f) => /efectivo/i.test(f.forma)).reduce((s, f) => s + f.monto, 0));
  const listaGastos = (await c.query(
    `SELECT g.id, g.categoria, g.concepto, g.monto::float, g.anulado, g.tipo_pago_id AS "tipoPagoId", tp.nombre AS forma FROM gastos g LEFT JOIN tipos_pago tp ON tp.id = g.tipo_pago_id
      WHERE g.fecha = $1 ORDER BY g.anulado, g.id DESC`, [fecha])).rows;
  // "todas" = todo lo registrado hasta ese día.
  const acumulado = (await c.query(
    `SELECT (SELECT COALESCE(sum(p.monto), 0)::float FROM pagos p JOIN tipos_pago tp ON tp.id = p.tipo_pago_id
              WHERE NOT p.anulado AND p.fecha <= $1 AND tp.nombre ILIKE '%efectivo%') AS ventas,
            (SELECT COALESCE(sum(total), 0)::float FROM compras WHERE estado = 'registrada' AND fecha = $1) AS "comprasDia",
            (SELECT COALESCE(sum(total), 0)::float FROM compras WHERE estado = 'registrada' AND fecha <= $1) AS "comprasTodas"`, [fecha])).rows[0];
  return { formas, cobros, gastos: r2(gastos), listaGastos,
    ventas: { dia: cobros, todas: r2(acumulado.ventas) }, compras: { dia: r2(acumulado.comprasDia), todas: r2(acumulado.comprasTodas), no: 0 } };
}

caja.get("/", asyncHandler(async (req, res) => {
  const fecha = fechaISO.default(hoyISO()).parse(req.query.fecha);
  const [mov, cierre, anterior, historial] = await Promise.all([
    movimientosDelDia({ query }, fecha),
    query(`SELECT k.id, k.fecha, k.fondo_inicial::float AS "fondoInicial", k.cobros::float, k.gastos::float, k.otras_entradas::float AS "otrasEntradas",
             k.otras_salidas::float AS "otrasSalidas", k.esperado::float, k.contado::float, k.diferencia::float, k.observaciones,
             k.compras, k.ventas_alcance AS "ventasAlcance", k.compras_alcance AS "comprasAlcance",
             u.nombres || ' ' || u.apellidos AS usuario
           FROM cierres_caja k LEFT JOIN usuarios u ON u.id = k.usuario_id WHERE k.fecha = $1 AND NOT k.anulado`, [fecha]),
    query("SELECT contado::float FROM cierres_caja WHERE fecha < $1 AND NOT anulado ORDER BY fecha DESC LIMIT 1", [fecha]),
    query(`SELECT id, fecha, esperado::float, contado::float, diferencia::float, anulado FROM cierres_caja ORDER BY fecha DESC, id DESC LIMIT 30`),
  ]);
  res.json({ data: { fecha, ...mov, cierre: cierre.rows[0] ?? null, fondoSugerido: anterior.rows[0]?.contado ?? 0,
    historial: historial.rows, puedeReabrir: puedeReabrir(req.user.rol) } });
}));

// Gastos del día: se apuntan aquí mismo. El vendedor solo los que paga en efectivo de la gaveta.
caja.post("/gastos", asyncHandler(async (req, res) => {
  const d = z.object({ fecha: fechaISO, categoria: z.enum(CATEGORIAS_GASTO), concepto: textoLibreReq(160, "El concepto"),
    monto: z.coerce.number().positive("El monto debe ser mayor que cero").max(99999999), tipoPagoId: id }).parse(req.body);
  if (d.fecha > hoyISO()) throw new HttpError(400, "La fecha no puede ser futura");
  const forma = (await query("SELECT nombre FROM tipos_pago WHERE id = $1", [d.tipoPagoId])).rows[0];
  if (!forma) throw new HttpError(400, "La forma de pago no existe");
  const efectivo = /efectivo/i.test(forma.nombre);
  if (!efectivo && !puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo puedes registrar gastos pagados en efectivo");
  if (efectivo && (await query("SELECT 1 FROM cierres_caja WHERE fecha = $1 AND NOT anulado", [d.fecha])).rowCount) throw new HttpError(409, "La caja de ese día ya está cerrada: hay que anular o editar el cierre");
  const r = await query("INSERT INTO gastos (fecha,categoria,concepto,monto,tipo_pago_id,usuario_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [d.fecha, d.categoria, d.concepto, d.monto, d.tipoPagoId, req.user.id]);
  res.status(201).json({ data: { id: r.rows[0].id } });
}));
// Corregir un gasto ya registrado, o volver a activar uno anulado.
caja.put("/gastos/:id", asyncHandler(async (req, res) => {
  if (!puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede editar un gasto");
  const d = z.object({ categoria: z.enum(CATEGORIAS_GASTO), concepto: textoLibreReq(160, "El concepto"),
    monto: z.coerce.number().positive("El monto debe ser mayor que cero").max(99999999), tipoPagoId: id }).parse(req.body);
  const r = await query("UPDATE gastos SET categoria=$1, concepto=$2, monto=$3, tipo_pago_id=$4 WHERE id=$5 AND NOT anulado",
    [d.categoria, d.concepto, d.monto, d.tipoPagoId, id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Gasto no encontrado");
  res.json({ data: { ok: true } });
}));
caja.post("/gastos/:id/activar", asyncHandler(async (req, res) => {
  if (!puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede activar un gasto");
  const r = await query("UPDATE gastos SET anulado = false WHERE id = $1 AND anulado", [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Gasto no encontrado");
  res.json({ data: { ok: true } });
}));
caja.delete("/gastos/:id", asyncHandler(async (req, res) => {
  if (!puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede anular un gasto");
  const r = await query("UPDATE gastos SET anulado = true WHERE id = $1 AND NOT anulado", [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Gasto no encontrado");
  res.json({ data: { ok: true } });
}));

const cierreSchema = z.object({ fecha: fechaISO, fondoInicial: monto, otrasEntradas: monto.default(0), otrasSalidas: monto.default(0),
  contado: monto, observaciones: textoLibre(300, "Las observaciones"),
  ventasAlcance: z.enum(["dia", "todas"]).default("dia"), comprasAlcance: z.enum(["dia", "todas", "no"]).default("dia") });

// Las ventas, compras y gastos se calculan en el servidor: no se confía en el navegador.
async function calcular(c, d) {
  const m = await movimientosDelDia(c, d.fecha);
  const cobros = m.ventas[d.ventasAlcance];
  const compras = m.compras[d.comprasAlcance];
  const esperado = r2(d.fondoInicial + cobros - compras - m.gastos + d.otrasEntradas - d.otrasSalidas);
  const diferencia = r2(d.contado - esperado);
  if (diferencia !== 0 && !d.observaciones) throw new HttpError(400, "Hay una diferencia: explica el motivo en las observaciones");
  return { esperado, diferencia, valores: [d.fondoInicial, cobros, m.gastos, d.otrasEntradas, d.otrasSalidas, esperado, d.contado, diferencia,
    d.observaciones ?? null, compras, d.ventasAlcance, d.comprasAlcance] };
}
const CAMPOS = "fondo_inicial,cobros,gastos,otras_entradas,otras_salidas,esperado,contado,diferencia,observaciones,compras,ventas_alcance,compras_alcance";

caja.post("/", asyncHandler(async (req, res) => {
  const d = cierreSchema.parse(req.body);
  if (d.fecha > hoyISO()) throw new HttpError(400, "No se puede cerrar la caja de un día futuro");
  const out = await tx(async (c) => {
    if ((await c.query("SELECT 1 FROM cierres_caja WHERE fecha = $1 AND NOT anulado", [d.fecha])).rowCount) throw new HttpError(409, "La caja de ese día ya está cerrada");
    const k = await calcular(c, d);
    await c.query(`INSERT INTO cierres_caja (fecha,usuario_id,${CAMPOS}) VALUES ($1,$2,${k.valores.map((_, i) => `$${i + 3}`).join(",")})`,
      [d.fecha, req.user.id, ...k.valores]);
    return { esperado: k.esperado, diferencia: k.diferencia };
  });
  res.status(201).json({ data: out });
}));

caja.put("/:id", asyncHandler(async (req, res) => {
  if (!puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede editar un cierre");
  const cid = id.parse(req.params.id);
  const d = cierreSchema.parse(req.body);
  const out = await tx(async (c) => {
    const actual = (await c.query("SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha FROM cierres_caja WHERE id = $1 AND NOT anulado FOR UPDATE", [cid])).rows[0];
    if (!actual) throw new HttpError(404, "Cierre no encontrado");
    const k = await calcular(c, { ...d, fecha: actual.fecha });
    await c.query(`UPDATE cierres_caja SET (${CAMPOS}) = (${k.valores.map((_, i) => `$${i + 2}`).join(",")}) WHERE id = $1`, [cid, ...k.valores]);
    return { esperado: k.esperado, diferencia: k.diferencia };
  });
  res.json({ data: out });
}));

// Anular no borra: el cierre queda en el historial y el día se puede volver a cerrar.
caja.post("/:id/anular", asyncHandler(async (req, res) => {
  if (!puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede anular un cierre");
  const r = await query("UPDATE cierres_caja SET anulado = true WHERE id = $1 AND NOT anulado", [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Cierre no encontrado");
  res.json({ data: { ok: true } });
}));

caja.post("/:id/activar", asyncHandler(async (req, res) => {
  if (!puedeReabrir(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede activar un cierre");
  const r = await query("UPDATE cierres_caja SET anulado = false WHERE id = $1 AND anulado", [id.parse(req.params.id)]).catch((e) => {
    if (e.code === "23505") throw new HttpError(409, "Ese día ya tiene otro cierre activo: anúlalo primero");
    throw e;
  });
  if (!r.rowCount) throw new HttpError(404, "Cierre no encontrado");
  res.json({ data: { ok: true } });
}));
