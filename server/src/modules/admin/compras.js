import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { likePattern } from "../../utils/text.js";
import { paginacion, metaPaginas, fechaISO, id } from "../../utils/http.js";
import { nombreEmpresa, rucNI, telefonoNI, correoValido, direccion, textoLibre } from "../../utils/validar.js";
import { permitir, auditar } from "../../middleware/auth.js";

export const compras = Router();
compras.use(permitir("compras"));

const provSchema = z.object({
  nombre: nombreEmpresa, ruc: rucNI, telefono: telefonoNI, correo: correoValido, direccion,
});

compras.get("/proveedores", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, nombre, ruc, telefono, correo, direccion FROM proveedores WHERE activo ORDER BY nombre`);
  res.json({ data: rows });
}));
compras.post("/proveedores", asyncHandler(async (req, res) => {
  const d = provSchema.parse(req.body);
  const r = await query("INSERT INTO proveedores (nombre,ruc,telefono,correo,direccion) VALUES ($1,$2,$3,$4,$5) RETURNING id", [d.nombre, d.ruc, d.telefono, d.correo, d.direccion]);
  await auditar(req, "crear", "proveedores", r.rows[0].id);
  res.status(201).json({ data: { id: r.rows[0].id } });
}));
compras.put("/proveedores/:id", asyncHandler(async (req, res) => {
  const d = provSchema.parse(req.body);
  await query("UPDATE proveedores SET nombre=$1,ruc=$2,telefono=$3,correo=$4,direccion=$5 WHERE id=$6", [d.nombre, d.ruc, d.telefono, d.correo, d.direccion, id.parse(req.params.id)]);
  res.json({ data: { ok: true } });
}));
compras.delete("/proveedores/:id", asyncHandler(async (req, res) => {
  await query("UPDATE proveedores SET activo = false WHERE id = $1", [id.parse(req.params.id)]);
  res.json({ data: { ok: true } });
}));

compras.get("/", asyncHandler(async (req, res) => {
  const p = paginacion(req.query);
  const { rows } = await query(
    `SELECT c.id, c.numero, c.fecha, c.total::float, c.estado, pr.nombre AS proveedor
     FROM compras c LEFT JOIN proveedores pr ON pr.id = c.proveedor_id ORDER BY c.fecha DESC, c.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`);
  const n = (await query("SELECT count(*)::int AS n FROM compras")).rows[0].n;
  res.json({ data: rows, meta: metaPaginas(n, p) });
}));

compras.get("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const c = (await query(`SELECT c.id, c.numero, c.fecha, c.total::float, c.estado, c.nota, pr.nombre AS proveedor FROM compras c LEFT JOIN proveedores pr ON pr.id = c.proveedor_id WHERE c.id=$1`, [cid])).rows[0];
  if (!c) throw new HttpError(404, "Compra no encontrada");
  const items = (await query(`SELECT d.id, p.codigo, p.modelo, d.cantidad, d.costo_unitario::float AS "costoUnitario" FROM compra_detalles d JOIN productos p ON p.id = d.producto_id WHERE d.compra_id = $1`, [cid])).rows;
  res.json({ data: { ...c, items } });
}));

const compraSchema = z.object({
  proveedorId: id.optional().nullable(),
  fecha: fechaISO.optional(),
  nota: textoLibre(300, "La nota"),
  items: z.array(z.object({ productoId: id, cantidad: z.coerce.number().int().min(1).max(100000), costoUnitario: z.coerce.number().min(0) })).min(1, "Agrega al menos un producto").max(100),
});

// Registrar una compra suma las existencias (kardex) y actualiza el costo del producto.
compras.post("/", asyncHandler(async (req, res) => {
  const d = compraSchema.parse(req.body);
  const out = await tx(async (c) => {
    const total = d.items.reduce((s, i) => s + i.cantidad * i.costoUnitario, 0);
    const comp = (await c.query("INSERT INTO compras (proveedor_id,fecha,total,nota,usuario_id) VALUES ($1,COALESCE($2::date,CURRENT_DATE),$3,$4,$5) RETURNING id, numero",
      [d.proveedorId ?? null, d.fecha ?? null, total, d.nota, req.user.id])).rows[0];
    for (const i of d.items) {
      await c.query("INSERT INTO compra_detalles (compra_id,producto_id,cantidad,costo_unitario) VALUES ($1,$2,$3,$4)", [comp.id, i.productoId, i.cantidad, i.costoUnitario]);
      await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,costo_unitario,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'compra',$2,$3,'compra',$4,$5,$6)`,
        [i.productoId, i.cantidad, i.costoUnitario, comp.id, req.user.id, `Compra ${comp.numero}`]);
      await c.query("UPDATE productos SET costo = $1 WHERE id = $2", [i.costoUnitario, i.productoId]);
    }
    await auditar(req, "crear", "compras", comp.id, { total }, c);
    return comp;
  });
  res.status(201).json({ data: out });
}));

compras.post("/:id/anular", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  await tx(async (c) => {
    const comp = (await c.query("SELECT estado, numero FROM compras WHERE id = $1 FOR UPDATE", [cid])).rows[0];
    if (!comp) throw new HttpError(404, "Compra no encontrada");
    if (comp.estado === "anulada") throw new HttpError(409, "La compra ya está anulada");
    const items = (await c.query("SELECT producto_id, cantidad FROM compra_detalles WHERE compra_id = $1", [cid])).rows;
    for (const i of items) {
      try {
        await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'ajuste',$2,'compra',$3,$4,$5)`,
          [i.producto_id, -i.cantidad, cid, req.user.id, `Anulación de ${comp.numero}`]);
      } catch (e) { if (e.code === "23514") throw new HttpError(409, "No se puede anular: parte de esa mercadería ya se vendió"); throw e; }
    }
    await c.query("UPDATE compras SET estado = 'anulada' WHERE id = $1", [cid]);
    await auditar(req, "anular", "compras", cid, null, c);
  });
  res.json({ data: { ok: true } });
}));
