import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { fechaISO, id } from "../../utils/http.js";
import { textoLibre, textoLibreReq } from "../../utils/validar.js";
import { permitir } from "../../middleware/auth.js";

export const entregas = Router();
entregas.use(permitir("entregas"));

const FLUJO = ["taller", "solicitado", "en_proceso", "terminado", "entregado"];

entregas.get("/", asyncHandler(async (req, res) => {
  const estado = z.enum([...FLUJO, "cancelado", "activas"]).default("activas").parse(req.query.estado);
  const where = estado === "activas" ? "o.estado NOT IN ('entregado','cancelado')" : "o.estado = $1";
  const { rows } = await query(
    `SELECT o.id, o.estado, o.fecha_estimada AS "fechaEstimada", o.fecha_entrega AS "fechaEntrega", o.observaciones,
            v.id AS "ventaId", v.numero AS venta, v.estado AS "estadoVenta", (v.total - v.pagado)::float AS saldo,
            COALESCE(c.nombre_completo, c.razon_social) AS cliente, c.telefono, e.numero AS expediente, e.beneficiario_nombre AS beneficiario, i.descripcion
     FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id JOIN ventas v ON v.id = i.venta_id
     JOIN clientes c ON c.id = v.cliente_id JOIN expedientes e ON e.id = o.expediente_id
     WHERE ${where} ORDER BY o.creado_en DESC LIMIT 200`, estado === "activas" ? [] : [estado]);
  const conteo = (await query("SELECT estado, count(*)::int AS n FROM ordenes_lente GROUP BY estado")).rows;
  res.json({ data: rows, meta: { conteo: Object.fromEntries(conteo.map((c) => [c.estado, c.n])) } });
}));

entregas.patch("/:id", asyncHandler(async (req, res) => {
  const oid = id.parse(req.params.id);
  const d = z.object({ estado: z.enum([...FLUJO, "cancelado"]).optional(), fechaEstimada: fechaISO.optional().nullable(), observaciones: textoLibre(300, "Las observaciones") }).parse(req.body);
  await tx(async (c) => {
    const o = (await c.query(
      `SELECT o.estado, o.expediente_id, v.estado AS estado_venta, v.numero FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id JOIN ventas v ON v.id = i.venta_id WHERE o.id = $1 FOR UPDATE OF o`, [oid])).rows[0];
    if (!o) throw new HttpError(404, "Orden no encontrada");
    if (["entregado", "cancelado"].includes(o.estado)) throw new HttpError(409, "Esta orden ya está cerrada");
    if (d.estado && d.estado !== o.estado) {
      if (d.estado !== "cancelado" && FLUJO.indexOf(d.estado) !== FLUJO.indexOf(o.estado) + 1)
        throw new HttpError(409, `El siguiente paso después de «${o.estado}» es «${FLUJO[FLUJO.indexOf(o.estado) + 1]}»`);
      if (d.estado === "entregado") {
        if (o.estado_venta !== "pagada") throw new HttpError(409, `No se puede entregar: la venta ${o.numero} tiene saldo pendiente`);
        const cfg = Object.fromEntries((await c.query("SELECT clave, valor FROM configuracion WHERE clave IN ('garantia_meses','renovacion_meses')")).rows.map((r) => [r.clave, r.valor]));
        await c.query("UPDATE ordenes_lente SET fecha_entrega = CURRENT_DATE, entregado_por = $2 WHERE id = $1", [oid, req.user.id]);
        await c.query(`INSERT INTO garantias (orden_id, fecha_inicio, fecha_fin) VALUES ($1, CURRENT_DATE, CURRENT_DATE + ($2 || ' months')::interval)`, [oid, cfg.garantia_meses ?? "6"]);
        await c.query(`UPDATE expedientes SET renovar_en = CURRENT_DATE + ($2 || ' months')::interval WHERE id = $1`, [o.expediente_id, cfg.renovacion_meses ?? "12"]);
      }
      await c.query("UPDATE ordenes_lente SET estado = $2, actualizado_en = now() WHERE id = $1", [oid, d.estado]);
    }
    if (d.fechaEstimada !== undefined || d.observaciones !== undefined)
      await c.query("UPDATE ordenes_lente SET fecha_estimada = COALESCE($2, fecha_estimada), observaciones = COALESCE($3, observaciones), actualizado_en = now() WHERE id = $1", [oid, d.fechaEstimada ?? null, d.observaciones]);
  });
  res.json({ data: { ok: true } });
}));

// Garantías y reclamos
entregas.get("/garantias", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT g.id, g.fecha_inicio AS "fechaInicio", g.fecha_fin AS "fechaFin",
            CASE WHEN g.estado = 'vigente' AND g.fecha_fin < CURRENT_DATE THEN 'vencida' ELSE g.estado END AS estado,
            COALESCE(c.nombre_completo, c.razon_social) AS cliente, e.beneficiario_nombre AS beneficiario, e.numero AS expediente,
            (SELECT count(*)::int FROM reclamos_garantia r WHERE r.garantia_id = g.id AND NOT r.anulado) AS reclamos
     FROM garantias g JOIN ordenes_lente o ON o.id = g.orden_id JOIN venta_items i ON i.id = o.venta_item_id JOIN ventas v ON v.id = i.venta_id
     JOIN clientes c ON c.id = v.cliente_id JOIN expedientes e ON e.id = o.expediente_id ORDER BY g.fecha_fin DESC LIMIT 200`);
  res.json({ data: rows });
}));
entregas.get("/garantias/:id/reclamos", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, fecha, motivo, solucion, estado, anulado FROM reclamos_garantia WHERE garantia_id = $1 ORDER BY fecha DESC, id DESC`, [id.parse(req.params.id)]);
  res.json({ data: rows });
}));
entregas.post("/garantias/:id/reclamos", asyncHandler(async (req, res) => {
  const gid = id.parse(req.params.id);
  const d = z.object({ motivo: textoLibreReq(500, "El motivo").refine((v) => v.length >= 5, "Describe el motivo") }).parse(req.body);
  const g = (await query("SELECT estado, fecha_fin FROM garantias WHERE id = $1", [gid])).rows[0];
  if (!g) throw new HttpError(404, "Garantía no encontrada");
  if (g.estado === "anulada" || new Date(g.fecha_fin) < new Date(new Date().toDateString())) throw new HttpError(409, "La garantía no está vigente");
  const r = await query("INSERT INTO reclamos_garantia (garantia_id,motivo,usuario_id) VALUES ($1,$2,$3) RETURNING id", [gid, d.motivo, req.user.id]);
  res.status(201).json({ data: { id: r.rows[0].id } });
}));
// Todos los reclamos de garantía (pantalla Reclamos).
entregas.get("/reclamos", asyncHandler(async (req, res) => {
  const estado = z.enum(["pendiente", "en_proceso", "resuelto", "rechazado"]).optional().parse(req.query.estado);
  const { rows } = await query(
    `SELECT r.id, r.fecha, r.motivo, r.solucion, r.estado, r.anulado, r.garantia_id AS "garantiaId", COALESCE(c.nombre_completo, c.razon_social) AS cliente, v.numero AS venta, e.numero AS expediente
     FROM reclamos_garantia r JOIN garantias g ON g.id = r.garantia_id JOIN ordenes_lente o ON o.id = g.orden_id JOIN venta_items i ON i.id = o.venta_item_id
     JOIN ventas v ON v.id = i.venta_id JOIN clientes c ON c.id = v.cliente_id JOIN expedientes e ON e.id = o.expediente_id
     WHERE ($1::text IS NULL OR r.estado = $1) ORDER BY r.fecha DESC, r.id DESC LIMIT 300`, [estado ?? null]);
  res.json({ data: rows });
}));
entregas.patch("/reclamos/:id", asyncHandler(async (req, res) => {
  const d = z.object({
    estado: z.enum(["pendiente", "en_proceso", "resuelto", "rechazado"]),
    solucion: textoLibre(500, "La solución").refine((v) => v == null || (v.length >= 8 && v.split(" ").length >= 2), "Explica la solución con al menos dos palabras"),
  }).parse(req.body);
  const rid = id.parse(req.params.id);
  const actual = (await query("SELECT solucion FROM reclamos_garantia WHERE id = $1", [rid])).rows[0];
  if (!actual) throw new HttpError(404, "Reclamo no encontrado");
  if (["resuelto", "rechazado"].includes(d.estado) && !(d.solucion ?? actual.solucion)) throw new HttpError(400, "Escribe la solución que se le dio al cliente");
  await query("UPDATE reclamos_garantia SET estado = $1, solucion = COALESCE($2, solucion) WHERE id = $3", [d.estado, d.solucion, rid]);
  res.json({ data: { ok: true } });
}));

// Anular o activar un reclamo.
for (const [accion, valor] of [["anular", true], ["activar", false]])
  entregas.post(`/reclamos/:id/${accion}`, asyncHandler(async (req, res) => {
    const r = await query("UPDATE reclamos_garantia SET anulado = $1 WHERE id = $2 AND anulado <> $1", [valor, id.parse(req.params.id)]);
    if (!r.rowCount) throw new HttpError(404, "Reclamo no encontrado");
    res.json({ data: { ok: true } });
  }));

// Editar el vencimiento de una garantía, anularla o activarla.
entregas.patch("/garantias/:id", asyncHandler(async (req, res) => {
  const d = z.object({ fechaFin: fechaISO.optional(), estado: z.enum(["vigente", "anulada"]).optional() }).parse(req.body);
  const r = await query("UPDATE garantias SET fecha_fin = COALESCE($1::date, fecha_fin), estado = COALESCE($2, estado) WHERE id = $3 AND COALESCE($1::date, fecha_fin) >= fecha_inicio",
    [d.fechaFin ?? null, d.estado ?? null, id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(409, "La fecha de vencimiento no puede ser anterior al inicio de la garantía");
  res.json({ data: { ok: true } });
}));

// Activar una orden de lente cancelada.
entregas.post("/:id/activar", asyncHandler(async (req, res) => {
  const r = await query(
    `UPDATE ordenes_lente o SET estado = 'solicitado', actualizado_en = now() FROM venta_items i JOIN ventas v ON v.id = i.venta_id
      WHERE o.id = $1 AND i.id = o.venta_item_id AND o.estado = 'cancelado' AND v.estado <> 'anulada'`, [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(409, "No se puede activar: la orden no está cancelada o su venta está anulada");
  res.json({ data: { ok: true } });
}));
