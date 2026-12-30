import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { normalizar, likePattern } from "../../utils/text.js";
import { paginacion, metaPaginas, fechaISO, id } from "../../utils/http.js";
import { codigoProducto, textoLibre, textoLibreReq } from "../../utils/validar.js";
import { permitir } from "../../middleware/auth.js";
import { hoy } from "../../utils/fechas.js";

export const ventas = Router();
ventas.use(permitir("ventas"));

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Resumen y precio de un lente a partir de su expediente (tipo base + recargos de material + tratamiento).
// Texto corto de las medidas de un ojo; omite lo que no se llenó.
function medidasTxt(esf, cil, eje, add) {
  const n = (v) => (v == null ? null : (Number(v) > 0 ? "+" : "") + Number(v).toFixed(2));
  const partes = [["ESF", n(esf)], ["CIL", n(cil)], ["EJE", eje == null ? null : `${eje}°`], ["ADD", n(add)]].filter(([, v]) => v);
  return partes.length ? partes.map(([k, v]) => `${k} ${v}`).join(" ") : "sin datos";
}

export async function resumenLente(c, expedienteId) {
  const { rows } = await c.query(
    `SELECT e.id, e.numero, e.estado, e.cliente_id, e.beneficiario_nombre, e.tipo_lente, tl.nombre AS tipo_nombre, tl.precio_base::float AS base,
            e.materiales, t.nombre AS tratamiento, COALESCE(t.precio, 0)::float AS precio_tratamiento, e.codigo_aro, p.id AS producto_id,
            e.od_esf, e.od_cil, e.od_eje, e.od_add, e.oi_esf, e.oi_cil, e.oi_eje, e.oi_add
     FROM expedientes e LEFT JOIN tipos_lente tl ON tl.codigo = e.tipo_lente LEFT JOIN tratamientos t ON t.id = e.tratamiento_id
     LEFT JOIN productos p ON p.id = e.producto_id WHERE e.id = $1`, [expedienteId]);
  const e = rows[0];
  if (!e) throw new HttpError(404, "Expediente no encontrado");
  if (!e.tipo_lente) throw new HttpError(400, `El expediente ${e.numero} no tiene tipo de lente`);
  const mats = (await c.query("SELECT codigo, recargo::float FROM materiales_lente WHERE codigo = ANY($1)", [e.materiales])).rows;
  const recargo = mats.reduce((s, m) => s + m.recargo, 0);
  const f = (v) => (v == null ? "" : Number(v).toFixed(2));
  const desc = [e.tipo_nombre, e.materiales.join(" + "), e.tratamiento].filter(Boolean).join(", ");
  return {
    expedienteId: e.id, numero: e.numero, estado: e.estado, clienteId: e.cliente_id, beneficiario: e.beneficiario_nombre,
    descripcion: `Lentes ${desc}`, tipoLente: e.tipo_nombre, materiales: e.materiales, tratamiento: e.tratamiento,
    desglose: { tipo: e.base, materiales: recargo, tratamiento: e.precio_tratamiento },
    precio: r2(e.base + recargo + e.precio_tratamiento),
    montura: e.codigo_aro, productoId: e.producto_id,
    medidas: { od: medidasTxt(e.od_esf, e.od_cil, e.od_eje, e.od_add), oi: medidasTxt(e.oi_esf, e.oi_cil, e.oi_eje, e.oi_add) },
  };
}

// Importar examen: expedientes abiertos del cliente con su resumen y precio.
ventas.get("/clientes/:clienteId/expedientes", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.clienteId);
  const ids = (await query("SELECT id FROM expedientes WHERE cliente_id = $1 AND estado = 'abierto' AND tipo_lente IS NOT NULL ORDER BY fecha_examen DESC, id DESC LIMIT 20", [cid])).rows;
  const out = [];
  for (const r of ids) out.push(await resumenLente({ query }, r.id));
  res.json({ data: out });
}));

ventas.get("/", asyncHandler(async (req, res) => {
  const p = paginacion(req.query);
  const f = z.object({ q: z.string().trim().max(80).optional(), estado: z.enum(["abierta", "pagada", "anulada", "parcial", "pendiente"]).optional(),
    desde: fechaISO.optional(), hasta: fechaISO.optional() }).parse(req.query);
  const where = ["TRUE"]; const args = [];
  if (f.q) { args.push(likePattern(f.q)); where.push(`(c.busqueda LIKE $${args.length} OR lower(v.numero) LIKE $${args.length})`); }
  if (f.estado === "parcial") where.push("v.estado = 'abierta' AND v.pagado > 0");
  else if (f.estado === "pendiente") where.push("v.estado = 'abierta' AND v.pagado = 0");
  else if (f.estado) { args.push(f.estado); where.push(`v.estado = $${args.length}`); }
  if (f.desde) { args.push(f.desde); where.push(`v.fecha >= $${args.length}`); }
  if (f.hasta) { args.push(f.hasta); where.push(`v.fecha <= $${args.length}`); }
  const w = where.join(" AND ");
  const [n, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM ventas v JOIN clientes c ON c.id = v.cliente_id WHERE ${w}`, args),
    query(`SELECT v.id, v.numero, v.fecha, COALESCE(c.nombre_completo, c.razon_social) AS cliente, v.total::float, v.pagado::float,
             (v.total - v.pagado)::float AS saldo, v.estado, c.activo AS "clienteActivo",
             CASE WHEN v.estado = 'anulada' THEN 'anulada' WHEN v.pagado >= v.total THEN 'pagada' WHEN v.pagado > 0 THEN 'parcial' ELSE 'pendiente' END AS "estadoPago"
           FROM ventas v JOIN clientes c ON c.id = v.cliente_id WHERE ${w} ORDER BY v.fecha DESC, v.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, args),
  ]);
  res.json({ data: rows, meta: metaPaginas(n.rows[0].n, p) });
}));

ventas.get("/:id", asyncHandler(async (req, res) => {
  const vid = id.parse(req.params.id);
  const v = (await query(
    `SELECT v.id, v.numero, v.fecha, v.cliente_id AS "clienteId", COALESCE(c.nombre_completo, c.razon_social) AS cliente, c.telefono, c.activo AS "clienteActivo",
            v.subtotal::float, v.descuento::float, v.total::float, v.pagado::float, (v.total - v.pagado)::float AS saldo, v.estado, v.nota,
            td.nombre AS documento, v.tipo_documento_id AS "tipoDocumentoId", v.numero_documento AS "numeroDocumento", u.nombres || ' ' || u.apellidos AS vendedor,
            COALESCE(c.cedula, c.ruc) AS "documentoCliente", c.direccion AS "direccionCliente", v.motivo_anulacion AS "motivoAnulacion",
            (SELECT COALESCE(e.razon_social, e.nombre_completo) FROM clientes e WHERE e.id = c.empresa_id) AS empresa,
            CASE WHEN v.estado = 'anulada' THEN 'anulada' WHEN v.pagado >= v.total THEN 'pagada' WHEN v.pagado > 0 THEN 'parcial' ELSE 'pendiente' END AS "estadoPago"
     FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN tipos_documento td ON td.id = v.tipo_documento_id LEFT JOIN usuarios u ON u.id = v.usuario_id
     WHERE v.id = $1`, [vid])).rows[0];
  if (!v) throw new HttpError(404, "Venta no encontrada");
  const [items, pagos, ordenes] = await Promise.all([
    query(`SELECT id, tipo, descripcion, detalle, expediente_id AS "expedienteId", cantidad, precio_unitario::float AS "precioUnitario", subtotal::float FROM venta_items WHERE venta_id = $1 ORDER BY id`, [vid]),
    query(`SELECT pg.id, pg.fecha, pg.monto::float, pg.es_adelanto AS "esAdelanto", pg.anulado, pg.recibido::float, pg.vuelto::float, tp.nombre AS "tipoPago" FROM pagos pg LEFT JOIN tipos_pago tp ON tp.id = pg.tipo_pago_id WHERE pg.venta_id = $1 ORDER BY pg.id`, [vid]),
    query(`SELECT o.id, o.estado, o.fecha_estimada AS "fechaEstimada", o.fecha_entrega AS "fechaEntrega" FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id WHERE i.venta_id = $1`, [vid]),
  ]);
  // Líneas de lente sin las medidas guardadas (datos antiguos): se toman de su expediente, para poder imprimirlas.
  for (const i of items.rows.filter((x) => x.tipo === "lente" && x.expedienteId && !x.detalle?.medidas)) {
    i.detalle = await resumenLente({ query }, i.expedienteId).catch(() => i.detalle);
  }
  res.json({ data: { ...v, items: items.rows, pagos: pagos.rows, ordenes: ordenes.rows } });
}));

const ventaSchema = z.object({
  clienteId: id,
  tipoDocumentoId: id.optional().nullable(),
  numeroDocumento: codigoProducto,
  tipoPagoId: id.optional().nullable(),
  adelanto: z.coerce.number().min(0).max(99999999).default(0),
  recibido: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(99999999).nullable()).default(null),
  nota: textoLibre(300, "La nota"),
  cotizacionId: id.optional().nullable(),
  fechaEntrega: z.preprocess((v) => (v === "" ? null : v), fechaISO.nullable().optional()),
  items: z.array(z.discriminatedUnion("tipo", [
    z.object({ tipo: z.literal("producto"), productoId: id, cantidad: z.coerce.number().int().min(1).max(1000).default(1), precioUnitario: z.coerce.number().min(0).optional() }),
    z.object({ tipo: z.literal("lente"), expedienteId: id }),
  ])).min(1, "Agrega al menos un artículo").max(40),
});

ventas.post("/", asyncHandler(async (req, res) => {
  const d = ventaSchema.parse(req.body);
  const out = await tx(async (c) => {
    const cli = (await c.query(
      `SELECT c.id, (c.es_afiliada OR COALESCE(e.es_afiliada, false)) AS es_afiliada,
              (CASE WHEN c.es_afiliada THEN c.descuento_corporativo ELSE COALESCE(e.descuento_corporativo, 0) END)::float AS pct
       FROM clientes c LEFT JOIN clientes e ON e.id = c.empresa_id AND e.activo WHERE c.id = $1 AND c.activo`, [d.clienteId])).rows[0];
    if (!cli) throw new HttpError(404, "Cliente no encontrado");
    // Venta que viene de una cotización vigente: se respetan los precios de productos y el descuento que se ofrecieron.
    let cot = null;
    if (d.cotizacionId) {
      cot = (await c.query("SELECT id, numero, estado, valida_hasta < $2::date AS vencida, cliente_id, items, descuento_pct::float AS pct FROM cotizaciones WHERE id = $1 FOR UPDATE", [d.cotizacionId, hoy()])).rows[0];
      if (!cot) throw new HttpError(404, "Cotización no encontrada");
      if (cot.estado !== "vigente" || cot.vencida) throw new HttpError(409, `La cotización ${cot.numero} ya no está vigente`);
      if (cot.cliente_id && cot.cliente_id !== d.clienteId) throw new HttpError(400, `La cotización ${cot.numero} es de otro cliente`);
    }
    const lineas = [];
    const vistos = new Set();
    const pedidas = new Map();   // unidades por producto, aunque venga repetido en varias líneas
    if (d.tipoPagoId && !(await c.query("SELECT 1 FROM tipos_pago WHERE id = $1 AND activo", [d.tipoPagoId])).rowCount) throw new HttpError(400, "La forma de pago no está activa");
    for (const it of d.items) {
      if (it.tipo === "lente") {
        if (vistos.has(`e${it.expedienteId}`)) throw new HttpError(400, "Un mismo expediente no puede venderse dos veces");
        vistos.add(`e${it.expedienteId}`);
        const exp = (await c.query("SELECT estado FROM expedientes WHERE id = $1 FOR UPDATE", [it.expedienteId])).rows[0];
        const r = await resumenLente(c, it.expedienteId);
        if (r.clienteId !== d.clienteId) throw new HttpError(400, `El expediente ${r.numero} pertenece a otro cliente`);
        if (exp.estado !== "abierto") throw new HttpError(409, `El expediente ${r.numero} ya fue vendido o anulado`);
        lineas.push({ tipo: "lente", expedienteId: r.expedienteId, descripcion: `${r.descripcion} (${r.beneficiario})`, detalle: r, cantidad: 1, precio: cot?.items.find((x) => x.tipo === "lente" && x.expedienteId === r.expedienteId)?.precio ?? r.precio });
      } else {
        const p = (await c.query("SELECT id, modelo, codigo, color, precio_venta::float AS precio, stock FROM productos WHERE id = $1 AND activo FOR UPDATE", [it.productoId])).rows[0];
        if (!p) throw new HttpError(404, "Producto no encontrado");
        const precio = cot?.items.find((x) => x.productoId === p.id)?.precio ?? p.precio ?? it.precioUnitario;
        if (precio == null || precio <= 0) throw new HttpError(400, `Indica el precio de ${p.modelo} (aún no tiene precio de venta)`);
        pedidas.set(p.id, (pedidas.get(p.id) ?? 0) + it.cantidad);
        if (p.stock < pedidas.get(p.id)) throw new HttpError(409, `Stock insuficiente de ${p.modelo} (disponible: ${p.stock})`);
        lineas.push({ tipo: "producto", productoId: p.id, descripcion: [p.modelo, p.color].filter(Boolean).join(" ") + ` (${p.codigo})`, cantidad: it.cantidad, precio });
      }
    }
    const subtotal = r2(lineas.reduce((s, l) => s + l.precio * l.cantidad, 0));
    const pct = Math.max(cli.es_afiliada ? cli.pct : 0, cot?.pct ?? 0);   // no se suman: se aplica el mayor
    const descuento = r2((subtotal * pct) / 100);
    const total = r2(subtotal - descuento);
    if (d.adelanto > total) throw new HttpError(400, "El adelanto no puede ser mayor que el total");
    if (d.recibido != null && d.adelanto > 0 && d.recibido < d.adelanto) throw new HttpError(400, "Lo recibido no puede ser menor que el adelanto");

    const v = (await c.query(
      `INSERT INTO ventas (cliente_id,tipo_documento_id,numero_documento,usuario_id,subtotal,descuento,total,nota) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, numero`,
      [d.clienteId, d.tipoDocumentoId ?? null, d.numeroDocumento, req.user.id, subtotal, descuento, total, d.nota])).rows[0];

    for (const l of lineas) {
      const it = (await c.query(
        `INSERT INTO venta_items (venta_id,tipo,producto_id,expediente_id,descripcion,detalle,cantidad,precio_unitario,subtotal,costo_unitario) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,(SELECT costo FROM productos WHERE id = $3::int)) RETURNING id`,
        [v.id, l.tipo, l.productoId ?? null, l.expedienteId ?? null, l.descripcion, l.detalle ? JSON.stringify(l.detalle) : null, l.cantidad, l.precio, r2(l.precio * l.cantidad)])).rows[0];
      if (l.tipo === "producto") {
        await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'venta',$2,'venta',$3,$4,$5)`,
          [l.productoId, -l.cantidad, v.id, req.user.id, `Venta ${v.numero}`]);
      } else {
        await c.query("INSERT INTO ordenes_lente (venta_item_id, expediente_id, fecha_estimada) VALUES ($1,$2,$3)", [it.id, l.expedienteId, d.fechaEntrega ?? null]);
        await c.query("UPDATE expedientes SET estado = 'vendido', actualizado_en = now() WHERE id = $1", [l.expedienteId]);
      }
    }
    if (d.adelanto > 0)
      await c.query("INSERT INTO pagos (venta_id,tipo_pago_id,monto,es_adelanto,usuario_id,recibido,vuelto) VALUES ($1,$2,$3,true,$4,$5,$6)",
        [v.id, d.tipoPagoId ?? null, d.adelanto, req.user.id, d.recibido, d.recibido != null ? r2(d.recibido - d.adelanto) : 0]);
    if (cot) await c.query("UPDATE cotizaciones SET estado = 'convertida', venta_id = $2, cliente_id = $3 WHERE id = $1", [cot.id, v.id, d.clienteId]);
    const saldo = r2(total - d.adelanto);
    return { id: v.id, numero: v.numero, subtotal, descuento, total, saldo };
  });
  res.status(201).json({ data: out });
}));

// Editar los datos del comprobante. Los artículos y precios no cambian: para eso se anula y se hace otra venta.
ventas.put("/:id", asyncHandler(async (req, res) => {
  const vid = id.parse(req.params.id);
  const d = z.object({ tipoDocumentoId: id.optional().nullable(), numeroDocumento: codigoProducto, nota: textoLibre(300, "La nota") }).parse(req.body);
  const r = await query("UPDATE ventas SET tipo_documento_id = $1, numero_documento = $2, nota = $3 WHERE id = $4 AND estado <> 'anulada'",
    [d.tipoDocumentoId ?? null, d.numeroDocumento ?? null, d.nota ?? null, vid]);
  if (!r.rowCount) throw new HttpError(409, "No se puede editar una venta anulada");
  res.json({ data: { ok: true } });
}));

ventas.post("/:id/pagos", asyncHandler(async (req, res) => {
  const vid = id.parse(req.params.id);
  const d = z.object({ monto: z.coerce.number().positive("Monto no válido").max(99999999), tipoPagoId: id.optional().nullable(), nota: textoLibre(200, "La nota"),
    recibido: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(99999999).nullable()).default(null) }).parse(req.body);
  if (d.recibido != null && d.recibido < d.monto) throw new HttpError(400, "Lo recibido no puede ser menor que el monto a cobrar");
  await tx(async (c) => {
    const v = (await c.query("SELECT total::float, pagado::float, estado FROM ventas WHERE id = $1 FOR UPDATE", [vid])).rows[0];
    if (!v) throw new HttpError(404, "Venta no encontrada");
    if (v.estado === "anulada") throw new HttpError(409, "La venta está anulada");
    if (d.tipoPagoId && !(await c.query("SELECT 1 FROM tipos_pago WHERE id = $1 AND activo", [d.tipoPagoId])).rowCount) throw new HttpError(400, "La forma de pago no está activa");
    if (d.monto > r2(v.total - v.pagado)) throw new HttpError(400, `El pago excede el saldo pendiente (${r2(v.total - v.pagado)})`);
    await c.query("INSERT INTO pagos (venta_id,tipo_pago_id,monto,usuario_id,nota,recibido,vuelto) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [vid, d.tipoPagoId ?? null, d.monto, req.user.id, d.nota, d.recibido, d.recibido != null ? r2(d.recibido - d.monto) : 0]);
  });
  res.status(201).json({ data: { ok: true, vuelto: d.recibido != null ? r2(d.recibido - d.monto) : 0 } });
}));

export async function anularVenta(c, vid, { motivo, devolver, usuarioId }) {
  const v = (await c.query("SELECT numero, estado FROM ventas WHERE id = $1 FOR UPDATE", [vid])).rows[0];
  if (!v) throw new HttpError(404, "Venta no encontrada");
  if (v.estado === "anulada") throw new HttpError(409, "La venta ya está anulada");
  const entregadas = (await c.query(`SELECT 1 FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id WHERE i.venta_id = $1 AND o.estado = 'entregado'`, [vid])).rowCount;
  if (entregadas) throw new HttpError(409, "No se puede anular: ya se entregaron lentes de esta venta");
  const items = (await c.query("SELECT id, tipo, producto_id, expediente_id, cantidad FROM venta_items WHERE venta_id = $1", [vid])).rows;
  for (const i of items) {
    if (i.tipo === "producto")
      await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'devolucion',$2,'venta',$3,$4,$5)`,
        [i.producto_id, i.cantidad, vid, usuarioId, `Anulación de ${v.numero}`]);
    else {
      await c.query("UPDATE ordenes_lente SET estado = 'cancelado', actualizado_en = now() WHERE venta_item_id = $1", [i.id]);
      // si el cliente está anulado, su expediente sigue anulado hasta que se active
      await c.query(`UPDATE expedientes e SET estado = CASE WHEN cl.activo THEN 'abierto' ELSE 'anulado' END, anulado_con_cliente = NOT cl.activo
        FROM clientes cl WHERE cl.id = e.cliente_id AND e.id = $1`, [i.expediente_id]);
    }
  }
  if (devolver) await c.query("UPDATE pagos SET anulado = true, nota = COALESCE(nota || ' | ', '') || 'Devuelto al anular la venta' WHERE venta_id = $1 AND NOT anulado", [vid]);
  await c.query("UPDATE ventas SET estado = 'anulada', anulada_en = now(), motivo_anulacion = $2 WHERE id = $1", [vid, motivo]);
}

ventas.post("/:id/anular", asyncHandler(async (req, res) => {
  if (!["administrador", "gerente"].includes(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede anular ventas");
  const vid = id.parse(req.params.id);
  const motivo = textoLibreReq(200, "El motivo").refine((v) => v.length >= 3, "Indica el motivo").parse(req.body?.motivo);
  const devolver = req.body?.devolver === true;
  await tx((c) => anularVenta(c, vid, { motivo, devolver, usuarioId: req.user.id }));
  res.json({ data: { ok: true } });
}));

// Deshacer una anulación: vuelve a descontar el inventario y a activar las órdenes de lentes.
export async function reactivarVenta(c, vid, usuarioId) {
  const v = (await c.query("SELECT numero, estado FROM ventas WHERE id = $1 FOR UPDATE", [vid])).rows[0];
  if (!v) throw new HttpError(404, "Venta no encontrada");
  if (v.estado !== "anulada") throw new HttpError(409, "La venta no está anulada");
  const items = (await c.query("SELECT id, tipo, producto_id, expediente_id, cantidad FROM venta_items WHERE venta_id = $1", [vid])).rows;
  for (const i of items) {
    if (i.tipo === "producto") {
      const p = (await c.query("SELECT modelo, stock FROM productos WHERE id = $1 FOR UPDATE", [i.producto_id])).rows[0];
      if (!p || p.stock < i.cantidad) throw new HttpError(409, `No hay stock suficiente de ${p?.modelo ?? "un producto"} para reactivar la venta`);
    } else {
      const e = (await c.query("SELECT numero, estado FROM expedientes WHERE id = $1 FOR UPDATE", [i.expediente_id])).rows[0];
      if (!e || e.estado !== "abierto") throw new HttpError(409, `El expediente ${e?.numero ?? ""} ya se usó en otra venta`);
    }
  }
  for (const i of items) {
    if (i.tipo === "producto")
      await c.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota) VALUES ($1,'venta',$2,'venta',$3,$4,$5)`,
        [i.producto_id, -i.cantidad, vid, usuarioId, `Reactivación de ${v.numero}`]);
    else {
      await c.query("UPDATE ordenes_lente SET estado = 'solicitado', actualizado_en = now() WHERE venta_item_id = $1 AND estado = 'cancelado'", [i.id]);
      await c.query("UPDATE expedientes SET estado = 'vendido', actualizado_en = now() WHERE id = $1", [i.expediente_id]);
    }
  }
  await c.query(`UPDATE ventas SET estado = CASE WHEN pagado >= total THEN 'pagada' ELSE 'abierta' END, anulada_en = NULL, motivo_anulacion = NULL WHERE id = $1`, [vid]);
}

ventas.post("/:id/reactivar", asyncHandler(async (req, res) => {
  if (!["administrador", "gerente"].includes(req.user.rol)) throw new HttpError(403, "Solo un administrador o gerente puede reactivar ventas");
  const vid = id.parse(req.params.id);
  await tx((c) => reactivarVenta(c, vid, req.user.id));
  res.json({ data: { ok: true } });
}));
