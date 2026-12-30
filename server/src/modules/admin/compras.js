import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { likePattern } from "../../utils/text.js";
import { paginacion, metaPaginas, fechaISO, id } from "../../utils/http.js";
import { nombreEmpresa, rucNI, telefonoNI, correoValido, direccion, textoLibre } from "../../utils/validar.js";
import { hoy } from "../../utils/fechas.js";
import { permitir } from "../../middleware/auth.js";
import { crearProducto, productoNuevoSchema } from "./inventario.js";

export const compras = Router();
compras.use(permitir("compras"));

const provSchema = z.object({
  nombre: nombreEmpresa, ruc: rucNI, telefono: telefonoNI, correo: correoValido, direccion,
});

function repetido(e) {
  if (e.code === "23505") throw new HttpError(409, e.constraint === "proveedores_ruc_uq" ? "Ya existe un proveedor con ese RUC" : "Ya existe un proveedor con ese nombre");
  throw e;
}

compras.get("/proveedores", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, nombre, ruc, telefono, correo, direccion FROM proveedores WHERE activo = $1 ORDER BY nombre`, [req.query.anulados !== "1"]);
  res.json({ data: rows });
}));
compras.post("/proveedores", asyncHandler(async (req, res) => {
  const d = provSchema.parse(req.body);
  const r = await query("INSERT INTO proveedores (nombre,ruc,telefono,correo,direccion) VALUES ($1,$2,$3,$4,$5) RETURNING id", [d.nombre, d.ruc, d.telefono, d.correo, d.direccion]).catch(repetido);
  res.status(201).json({ data: { id: r.rows[0].id } });
}));
compras.put("/proveedores/:id", asyncHandler(async (req, res) => {
  const d = provSchema.parse(req.body);
  const r = await query("UPDATE proveedores SET nombre=$1,ruc=$2,telefono=$3,correo=$4,direccion=$5 WHERE id=$6 AND activo", [d.nombre, d.ruc, d.telefono, d.correo, d.direccion, id.parse(req.params.id)]).catch(repetido);
  if (!r.rowCount) throw new HttpError(404, "Proveedor no encontrado");
  res.json({ data: { ok: true } });
}));
compras.delete("/proveedores/:id", asyncHandler(async (req, res) => {
  const r = await query("UPDATE proveedores SET activo = false WHERE id = $1 AND activo", [id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Proveedor no encontrado");
  res.json({ data: { ok: true } });
}));

compras.get("/", asyncHandler(async (req, res) => {
  const p = paginacion(req.query);
  const q = z.string().trim().max(80).optional().parse(req.query.q);
  const donde = `WHERE ($1::text IS NULL OR translate(lower(concat_ws(' ', c.numero, pr.nombre, to_char(c.fecha,'DD/MM/YYYY'), c.estado, c.total::text,
       (SELECT string_agg(pd.codigo || ' ' || pd.modelo, ' ') FROM compra_detalles d JOIN productos pd ON pd.id = d.producto_id WHERE d.compra_id = c.id))), 'áéíóúñü', 'aeiounu') LIKE $1)`;
  const args = [q ? likePattern(q) : null];
  const { rows } = await query(
    `SELECT c.id, c.numero, c.fecha, c.total::float, c.estado, pr.nombre AS proveedor
     FROM compras c LEFT JOIN proveedores pr ON pr.id = c.proveedor_id ${donde} ORDER BY c.fecha DESC, c.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, args);
  const n = (await query(`SELECT count(*)::int AS n FROM compras c LEFT JOIN proveedores pr ON pr.id = c.proveedor_id ${donde}`, args)).rows[0].n;
  res.json({ data: rows, meta: metaPaginas(n, p) });
}));

compras.get("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const c = (await query(`SELECT c.id, c.numero, c.fecha, c.total::float, c.estado, c.nota, c.proveedor_id AS "proveedorId", pr.nombre AS proveedor FROM compras c LEFT JOIN proveedores pr ON pr.id = c.proveedor_id WHERE c.id=$1`, [cid])).rows[0];
  if (!c) throw new HttpError(404, "Compra no encontrada");
  const items = (await query(`SELECT d.id, d.producto_id AS "productoId", p.codigo, p.modelo, p.precio_venta::float AS "precioVenta", d.cantidad, d.costo_unitario::float AS "costoUnitario" FROM compra_detalles d JOIN productos p ON p.id = d.producto_id WHERE d.compra_id = $1`, [cid])).rows;
  res.json({ data: { ...c, items } });
}));

const compraSchema = z.object({
  proveedorId: id.optional().nullable(),
  fecha: fechaISO.optional(),
  nota: textoLibre(300, "La nota"),
  items: z.array(z.object({
    productoId: id.optional(), nuevo: productoNuevoSchema.optional(),
    cantidad: z.coerce.number().int().min(1).max(100000), costoUnitario: z.coerce.number().min(0).max(10000000),
    precioVenta: z.coerce.number().min(0).max(10000000).optional(),   // si se indica, actualiza el precio de venta
  }).refine((i) => !!i.productoId !== !!i.nuevo, "Cada línea es un producto del inventario o uno nuevo")).min(1, "Agrega al menos un producto").max(100),
});

// Registrar una compra suma las existencias (kardex) y actualiza el costo del producto.
compras.post("/", asyncHandler(async (req, res) => {
  const d = compraSchema.parse(req.body);
  if (d.fecha && d.fecha > hoy()) throw new HttpError(400, "La fecha de la compra no puede ser futura");
  const out = await tx(async (c) => {
    if (d.proveedorId && !(await c.query("SELECT 1 FROM proveedores WHERE id = $1 AND activo", [d.proveedorId])).rowCount) throw new HttpError(400, "El proveedor no existe o está dado de baja");
    const ids = [...new Set(d.items.filter((i) => i.productoId).map((i) => i.productoId))];
    if ((await c.query("SELECT 1 FROM productos WHERE id = ANY($1) AND activo", [ids])).rowCount !== ids.length) throw new HttpError(400, "Hay un producto que no existe o está dado de baja");
    const total = d.items.reduce((s, i) => s + i.cantidad * i.costoUnitario, 0);
    const comp = (await c.query("INSERT INTO compras (proveedor_id,fecha,total,nota,usuario_id) VALUES ($1,COALESCE($2::date,CURRENT_DATE),$3,$4,$5) RETURNING id, numero",
      [d.proveedorId ?? null, d.fecha ?? null, total, d.nota, req.user.id])).rows[0];
    for (const i of d.items) {
      if (i.nuevo) i.productoId = await crearProducto(c, i.nuevo, i.costoUnitario);
      else if (i.precioVenta !== undefined) await c.query("UPDATE productos SET precio_venta = $1 WHERE id = $2", [i.precioVenta, i.productoId]);
      await c.query("INSERT INTO compra_detalles (compra_id,producto_id,cantidad,costo_unitario) VALUES ($1,$2,$3,$4)", [comp.id, i.productoId, i.cantidad, i.costoUnitario]);
      await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,costo_unitario,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'compra',$2,$3,'compra',$4,$5,$6)`,
        [i.productoId, i.cantidad, i.costoUnitario, comp.id, req.user.id, `Compra ${comp.numero}`]);
      await c.query("UPDATE productos SET costo = $1 WHERE id = $2", [i.costoUnitario, i.productoId]);
    }
    // Los productos recién creados, para que la pantalla les suba su foto.
    return { ...comp, nuevos: d.items.filter((i) => i.nuevo).map((i) => ({ codigo: i.nuevo.codigo, id: i.productoId })) };
  });
  res.status(201).json({ data: out });
}));

// Editar una compra registrada: el inventario se ajusta solo por la diferencia entre lo anterior y lo nuevo.
compras.put("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const d = compraSchema.parse(req.body);
  if (d.fecha && d.fecha > hoy()) throw new HttpError(400, "La fecha de la compra no puede ser futura");
  const out = await tx(async (c) => {
    const comp = (await c.query("SELECT id, numero, estado FROM compras WHERE id = $1 FOR UPDATE", [cid])).rows[0];
    if (!comp) throw new HttpError(404, "Compra no encontrada");
    if (comp.estado === "anulada") throw new HttpError(409, "No se puede editar una compra anulada");
    if (d.proveedorId && !(await c.query("SELECT 1 FROM proveedores WHERE id = $1", [d.proveedorId])).rowCount) throw new HttpError(400, "El proveedor no existe");
    const dif = new Map();   // producto → unidades de más (o de menos) respecto a lo que había
    for (const i of (await c.query("SELECT producto_id, cantidad FROM compra_detalles WHERE compra_id = $1", [cid])).rows)
      dif.set(i.producto_id, (dif.get(i.producto_id) ?? 0) - i.cantidad);
    await c.query("DELETE FROM compra_detalles WHERE compra_id = $1", [cid]);
    let total = 0;
    for (const i of d.items) {
      if (i.nuevo) i.productoId = await crearProducto(c, i.nuevo, i.costoUnitario);
      else if (i.precioVenta !== undefined) await c.query("UPDATE productos SET precio_venta = $1 WHERE id = $2", [i.precioVenta, i.productoId]);
      if (!(await c.query("UPDATE productos SET costo = $1 WHERE id = $2", [i.costoUnitario, i.productoId])).rowCount) throw new HttpError(400, "Hay un producto que no existe");
      await c.query("INSERT INTO compra_detalles (compra_id,producto_id,cantidad,costo_unitario) VALUES ($1,$2,$3,$4)", [cid, i.productoId, i.cantidad, i.costoUnitario]);
      dif.set(i.productoId, (dif.get(i.productoId) ?? 0) + i.cantidad);
      total += i.cantidad * i.costoUnitario;
    }
    for (const [productoId, cantidad] of dif) {
      if (!cantidad) continue;
      try {
        await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'ajuste',$2,'compra',$3,$4,$5)`,
          [productoId, cantidad, cid, req.user.id, `Edición de ${comp.numero}`]);
      } catch (e) { if (e.code === "23514") throw new HttpError(409, "No se puede reducir: parte de esa mercadería ya se vendió"); throw e; }
    }
    await c.query("UPDATE compras SET proveedor_id=$1, fecha=COALESCE($2::date, fecha), total=$3, nota=COALESCE($4, nota) WHERE id=$5",
      [d.proveedorId ?? null, d.fecha ?? null, total, d.nota ?? null, cid]);
    return { id: cid, numero: comp.numero, nuevos: d.items.filter((i) => i.nuevo).map((i) => ({ codigo: i.nuevo.codigo, id: i.productoId })) };
  });
  res.json({ data: out });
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
  });
  res.json({ data: { ok: true } });
}));

compras.post("/proveedores/:id/activar", asyncHandler(async (req, res) => {
  const r = await query("UPDATE proveedores SET activo = true WHERE id = $1 AND NOT activo", [id.parse(req.params.id)]).catch(repetido);
  if (!r.rowCount) throw new HttpError(404, "Proveedor no encontrado");
  res.json({ data: { ok: true } });
}));

// Activar una compra anulada: vuelve a sumar sus existencias.
compras.post("/:id/activar", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  await tx(async (c) => {
    const comp = (await c.query("SELECT estado, numero FROM compras WHERE id = $1 FOR UPDATE", [cid])).rows[0];
    if (!comp) throw new HttpError(404, "Compra no encontrada");
    if (comp.estado !== "anulada") throw new HttpError(409, "La compra no está anulada");
    for (const i of (await c.query("SELECT producto_id, cantidad FROM compra_detalles WHERE compra_id = $1", [cid])).rows)
      await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'ajuste',$2,'compra',$3,$4,$5)`,
        [i.producto_id, i.cantidad, cid, req.user.id, `Activación de ${comp.numero}`]);
    await c.query("UPDATE compras SET estado = 'registrada' WHERE id = $1", [cid]);
  });
  res.json({ data: { ok: true } });
}));
