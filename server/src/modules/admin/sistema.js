import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { hashPassword } from "../../utils/password.js";
import { paginacion, metaPaginas, fechaISO, id } from "../../utils/http.js";
import { hoy } from "../../utils/fechas.js";
import { permitir, auditar, PERMISOS } from "../../middleware/auth.js";
import { nombrePersona, correoValido, textoReq, textoLibre } from "../../utils/validar.js";
import { enviarCorreo } from "../../utils/mail.js";
import { likePattern } from "../../utils/text.js";

export const sistema = Router();

// Catálogos de apoyo para formularios (tipos de lente, materiales, tratamientos, pagos...).
sistema.get("/catalogos", permitir("inicio"), asyncHandler(async (req, res) => {
  const [tl, ml, tr, tp, td, cfg] = await Promise.all([
    query(`SELECT codigo, nombre, precio_base::float AS precio, precio_provisional AS provisional FROM tipos_lente ORDER BY orden`),
    query(`SELECT codigo, nombre, recargo::float, precio_provisional AS provisional FROM materiales_lente ORDER BY codigo`),
    query(`SELECT id, nombre, precio::float, precio_provisional AS provisional FROM tratamientos ORDER BY orden`),
    query(`SELECT id, nombre FROM tipos_pago WHERE activo ORDER BY id`),
    query(`SELECT id, nombre FROM tipos_documento WHERE activo ORDER BY id`),
    query(`SELECT clave, valor FROM configuracion`),
  ]);
  res.json({ data: { tiposLente: tl.rows, materiales: ml.rows, tratamientos: tr.rows, tiposPago: tp.rows, tiposDocumento: td.rows,
    config: Object.fromEntries(cfg.rows.map((r) => [r.clave, r.valor])) } });
}));

// Cosas pendientes que conviene resolver hoy; cada una solo se cuenta si el rol puede entrar a esa pantalla.
async function avisos(rol) {
  const puede = (m) => PERMISOS[m].includes(rol);
  const n = async (sql, args) => (await query(sql, args)).rows[0].n;
  const lista = [];
  const agregar = (clave, texto, cantidad, to) => { if (cantidad > 0) lista.push({ clave, texto, cantidad, to }); };
  if (puede("entregas")) {
    agregar("atrasadas", "Lentes atrasados", await n("SELECT count(*)::int AS n FROM ordenes_lente WHERE estado NOT IN ('terminado','entregado','cancelado') AND fecha_estimada < $1::date", [hoy()]), "/admin/entregas");
    agregar("listos", "Lentes listos para entregar", await n("SELECT count(*)::int AS n FROM ordenes_lente WHERE estado = 'terminado'"), "/admin/entregas?estado=terminado");
  }
  if (puede("ventas")) agregar("saldo", "Ventas con saldo por cobrar", await n("SELECT count(*)::int AS n FROM ventas WHERE estado = 'abierta'"), "/admin/ventas");
  if (puede("inventario")) agregar("stock", "Productos con stock bajo", await n("SELECT count(*)::int AS n FROM productos WHERE activo AND stock <= stock_minimo AND stock_minimo > 0"), "/admin/inventario");
  if (puede("caja")) agregar("caja", "Días con efectivo sin cuadrar (últimos 7)", await n(
    `SELECT count(DISTINCT p.fecha)::int AS n FROM pagos p JOIN tipos_pago tp ON tp.id = p.tipo_pago_id
      WHERE NOT p.anulado AND tp.nombre ILIKE '%efectivo%' AND p.fecha BETWEEN $1::date - 6 AND $1::date
        AND NOT EXISTS (SELECT 1 FROM cierres_caja k WHERE k.fecha = p.fecha AND NOT k.anulado)`, [hoy()]), "/admin/caja");
  return lista;
}

// Pantalla de inicio: avisos, próximas citas y renovaciones.
sistema.get("/inicio", permitir("inicio"), asyncHandler(async (req, res) => {
  const soloMias = req.user.rol === "optometrista";
  const [citas, renov] = await Promise.all([
    query(`SELECT c.id, c.fecha, to_char(c.hora,'HH24:MI') AS hora, c.motivo, c.estado, COALESCE(cl.nombre_completo, cl.razon_social) AS cliente, cl.telefono,
                  u.nombres || ' ' || u.apellidos AS profesional
           FROM citas c JOIN clientes cl ON cl.id = c.cliente_id JOIN usuarios u ON u.id = c.optometrista_id
           WHERE c.estado IN ('programada','confirmada') AND (c.fecha > $1::date OR (c.fecha = $1::date)) ${soloMias ? "AND c.optometrista_id = $2" : ""}
           ORDER BY c.fecha, c.hora LIMIT 8`, soloMias ? [hoy(), req.user.id] : [hoy()]),
    query(`SELECT e.id, e.numero, e.renovar_en AS "renovarEn", e.renovar_en < $1::date AS vencida, e.beneficiario_nombre AS beneficiario,
                  COALESCE(c.nombre_completo, c.razon_social) AS cliente, c.telefono, c.id AS "clienteId"
           FROM expedientes e JOIN clientes c ON c.id = e.cliente_id
           WHERE e.estado <> 'anulado' AND e.renovar_en <= $1::date + 30
             AND NOT EXISTS (SELECT 1 FROM expedientes n WHERE n.cliente_id = e.cliente_id AND n.beneficiario_busqueda = e.beneficiario_busqueda
                             AND n.estado <> 'anulado' AND (n.fecha_examen, n.id) > (e.fecha_examen, e.id))
           ORDER BY e.renovar_en LIMIT 12`, [hoy()]),
  ]);
  // Trabajo del día: cada lista solo se entrega si el rol puede entrar a esa pantalla.
  const lista = async (modulo, sql, args = []) => (PERMISOS[modulo].includes(req.user.rol) ? (await query(sql, args)).rows : null);
  const [trabajos, cobros, cotizaciones, reclamos] = await Promise.all([
    lista("entregas", `SELECT o.id, o.estado, o.fecha_estimada AS "fechaEstimada", v.id AS "ventaId", v.numero AS venta, (v.total - v.pagado)::float AS saldo,
        COALESCE(c.nombre_completo, c.razon_social) AS cliente, c.telefono, i.descripcion
      FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id JOIN ventas v ON v.id = i.venta_id JOIN clientes c ON c.id = v.cliente_id
      WHERE o.estado NOT IN ('entregado','cancelado') ORDER BY o.fecha_estimada NULLS LAST, o.creado_en LIMIT 8`),
    lista("ventas", `SELECT v.id, v.numero, v.fecha, (v.total - v.pagado)::float AS saldo, COALESCE(c.nombre_completo, c.razon_social) AS cliente, c.telefono
      FROM ventas v JOIN clientes c ON c.id = v.cliente_id WHERE v.estado = 'abierta' AND v.total > v.pagado ORDER BY v.fecha, v.id LIMIT 8`),
    lista("ventas", `SELECT q.id, q.numero, q.valida_hasta AS "validaHasta", q.total::float, COALESCE(c.nombre_completo, c.razon_social, q.cliente_nombre) AS cliente, COALESCE(c.telefono, q.telefono) AS telefono
      FROM cotizaciones q LEFT JOIN clientes c ON c.id = q.cliente_id WHERE q.estado = 'vigente' AND q.valida_hasta >= $1::date ORDER BY q.valida_hasta, q.id LIMIT 6`, [hoy()]),
    lista("entregas", `SELECT r.id, r.fecha, r.motivo, r.estado, COALESCE(c.nombre_completo, c.razon_social) AS cliente
      FROM reclamos_garantia r JOIN garantias g ON g.id = r.garantia_id JOIN ordenes_lente o ON o.id = g.orden_id JOIN venta_items i ON i.id = o.venta_item_id
      JOIN ventas v ON v.id = i.venta_id JOIN clientes c ON c.id = v.cliente_id
      WHERE NOT r.anulado AND r.estado IN ('pendiente','en_proceso') ORDER BY r.fecha, r.id LIMIT 6`),
  ]);
  // Ventas de los últimos doce meses, con los meses sin ventas en cero.
  const ventasMes = await lista("contabilidad", `SELECT to_char(m, 'YYYY-MM') AS etiqueta, count(v.id)::int AS n, COALESCE(sum(v.total), 0)::float AS monto, count(DISTINCT v.cliente_id)::int AS clientes,
      (SELECT COALESCE(sum(p.monto), 0)::float FROM pagos p WHERE NOT p.anulado AND date_trunc('month', p.fecha) = m) AS cobrado
    FROM generate_series(date_trunc('month', $1::date) - interval '11 months', date_trunc('month', $1::date), interval '1 month') m
    LEFT JOIN ventas v ON date_trunc('month', v.fecha) = m AND v.estado <> 'anulada' GROUP BY m ORDER BY m`, [hoy()]);
  const porCobrar = ventasMes && (await query("SELECT COALESCE(sum(total - pagado), 0)::float AS n FROM ventas WHERE estado = 'abierta' AND fecha >= date_trunc('month', $1::date) - interval '11 months'", [hoy()])).rows[0].n;
  // Tarjetas de arriba: datos que no salen en ninguna lista de la página y que llevan a su módulo.
  const [caja, expedientes, stock, compras] = await Promise.all([
    lista("caja", `SELECT COALESCE(sum(p.monto), 0)::float AS total, COALESCE(sum(p.monto) FILTER (WHERE t.nombre ILIKE '%efectivo%'), 0)::float AS efectivo
      FROM pagos p LEFT JOIN tipos_pago t ON t.id = p.tipo_pago_id WHERE NOT p.anulado AND p.fecha = $1::date`, [hoy()]),
    lista("expedientes", "SELECT count(*)::int AS n FROM expedientes WHERE estado = 'abierto'"),
    lista("inventario", `SELECT count(*) FILTER (WHERE stock <= stock_minimo AND stock_minimo > 0)::int AS bajos, count(*) FILTER (WHERE stock = 0)::int AS agotados FROM productos WHERE activo`),
    lista("compras", `SELECT COALESCE(sum(total), 0)::float AS total, count(*)::int AS n FROM compras WHERE estado = 'registrada' AND fecha BETWEEN date_trunc('month', $1::date) AND $1::date`, [hoy()]),
  ]);
  res.json({ data: { caja: caja?.[0] ?? null, expedientes: expedientes?.[0] ?? null, stock: stock?.[0] ?? null, compras: compras?.[0] ?? null, ventasMes, porCobrar, proximasCitas: citas.rows, renovaciones: renov.rows, trabajos, cobros, cotizaciones, reclamos, avisos: await avisos(req.user.rol) } });
}));

// Estadísticas de ventas y compras (administrador y gerente).
sistema.get("/dashboard", permitir("dashboard"), asyncHandler(async (req, res) => {
  const meses = z.coerce.number().int().min(3).max(24).default(12).parse(req.query.meses);
  const [serie, kpi, top, tipos] = await Promise.all([
    query(`WITH m AS (SELECT date_trunc('month', CURRENT_DATE) - (g || ' month')::interval AS mes FROM generate_series($1::int - 1, 0, -1) g)
           SELECT to_char(m.mes, 'YYYY-MM') AS mes,
             COALESCE((SELECT sum(total) FROM ventas v WHERE v.estado <> 'anulada' AND date_trunc('month', v.fecha) = m.mes), 0)::float AS ventas,
             COALESCE((SELECT sum(total) FROM compras c WHERE c.estado = 'registrada' AND date_trunc('month', c.fecha) = m.mes), 0)::float AS compras
           FROM m ORDER BY m.mes`, [meses]),
    query(`SELECT
        COALESCE((SELECT sum(total) FROM ventas WHERE estado <> 'anulada' AND date_trunc('month', fecha) = date_trunc('month', CURRENT_DATE)), 0)::float AS "ventasMes",
        COALESCE((SELECT sum(total) FROM compras WHERE estado = 'registrada' AND date_trunc('month', fecha) = date_trunc('month', CURRENT_DATE)), 0)::float AS "comprasMes",
        COALESCE((SELECT sum(total - pagado) FROM ventas WHERE estado = 'abierta'), 0)::float AS "porCobrar",
        COALESCE((SELECT sum(stock * costo) FROM productos WHERE activo), 0)::float AS "valorInventario",
        (SELECT count(*)::int FROM productos WHERE activo AND stock <= stock_minimo AND stock_minimo > 0) AS "bajoStock",
        (SELECT count(*)::int FROM ordenes_lente WHERE estado NOT IN ('entregado','cancelado')) AS "lentesEnProceso"`),
    query(`SELECT p.modelo, sum(i.cantidad)::int AS unidades, sum(i.subtotal)::float AS monto
           FROM venta_items i JOIN ventas v ON v.id = i.venta_id JOIN productos p ON p.id = i.producto_id
           WHERE v.estado <> 'anulada' AND v.fecha >= CURRENT_DATE - 90 GROUP BY p.modelo ORDER BY monto DESC LIMIT 5`),
    query(`SELECT i.tipo, sum(i.subtotal)::float AS monto FROM venta_items i JOIN ventas v ON v.id = i.venta_id
           WHERE v.estado <> 'anulada' AND v.fecha >= CURRENT_DATE - 90 GROUP BY i.tipo`),
  ]);
  res.json({ data: { serie: serie.rows, ...kpi.rows[0], topProductos: top.rows, porTipo: tipos.rows } });
}));

// Usuarios (solo administrador)
const passwordSchema = z.string().min(10, "Mínimo 10 caracteres").max(100).refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "Debe incluir letras y números");
const usuarioSchema = z.object({
  nombres: nombrePersona({ min: 1, max: 60, etiqueta: "El nombre" }), apellidos: nombrePersona({ min: 1, max: 60, etiqueta: "El apellido" }), email: textoReq(correoValido, "Escribe el correo"),
  rol: z.enum(["administrador", "gerente", "optometrista", "vendedor"]),
});
sistema.get("/usuarios", permitir("usuarios"), asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, nombres, apellidos, email, rol, activo, ultimo_acceso AS "ultimoAcceso" FROM usuarios ORDER BY activo DESC, nombres`);
  res.json({ data: rows });
}));
sistema.post("/usuarios", permitir("usuarios"), asyncHandler(async (req, res) => {
  const d = usuarioSchema.extend({ password: passwordSchema }).parse(req.body);
  try {
    const r = await query(`INSERT INTO usuarios (nombres,apellidos,email,rol,password_hash,debe_cambiar_password) VALUES ($1,$2,$3,$4,$5,true) RETURNING id`,
      [d.nombres, d.apellidos, d.email, d.rol, hashPassword(d.password)]);
    res.status(201).json({ data: { id: r.rows[0].id } });
  } catch (e) { if (e.code === "23505") throw new HttpError(409, "Ya existe un usuario con ese correo"); throw e; }
}));
sistema.put("/usuarios/:id", permitir("usuarios"), asyncHandler(async (req, res) => {
  const uid = id.parse(req.params.id);
  const d = usuarioSchema.extend({ activo: z.boolean().default(true), password: passwordSchema.optional().or(z.literal("")) }).parse(req.body);
  if (uid === req.user.id && (!d.activo || d.rol !== "administrador")) throw new HttpError(400, "No puedes desactivarte ni quitarte el rol de administrador");
  try {
    const r = await query("UPDATE usuarios SET nombres=$1, apellidos=$2, email=$3, rol=$4, activo=$5 WHERE id=$6", [d.nombres, d.apellidos, d.email, d.rol, d.activo, uid]);
    if (!r.rowCount) throw new HttpError(404, "Usuario no encontrado");
  } catch (e) { if (e.code === "23505") throw new HttpError(409, "Ya existe un usuario con ese correo"); throw e; }
  if (d.password) await query("UPDATE usuarios SET password_hash=$1, debe_cambiar_password=true, intentos_fallidos=0, bloqueado_hasta=NULL WHERE id=$2", [hashPassword(d.password), uid]);
  if (!d.activo || d.password) await query("UPDATE sesiones SET revocada = true WHERE usuario_id = $1", [uid]);
  res.json({ data: { ok: true } });
}));

// Sesiones activas (administrador): quién está conectado y cierre forzado.
sistema.get("/sesiones", permitir("usuarios"), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT s.id, s.usuario_id AS "usuarioId", u.nombres || ' ' || u.apellidos AS usuario, u.rol, s.ip, s.user_agent AS "userAgent", s.creada_en AS "creadaEn", s.expira_en AS "expiraEn", (s.id = $1) AS "esMia"
     FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE NOT s.revocada AND s.expira_en > now() AND s.ultima_actividad > now() - interval '30 minutes' ORDER BY s.creada_en DESC`, [req.user.sesionId]);
  res.json({ data: rows });
}));
sistema.post("/sesiones/:id/cerrar", permitir("usuarios"), asyncHandler(async (req, res) => {
  const sid = id.parse(req.params.id);
  if (sid === req.user.sesionId) throw new HttpError(400, "Esa es tu sesión actual; usa Salir");
  const r = await query("UPDATE sesiones SET revocada = true WHERE id = $1 AND NOT revocada", [sid]);
  if (!r.rowCount) throw new HttpError(404, "La sesión ya no está activa");
  await auditar(req, "cerrar_sesion", "sesiones", sid);
  res.json({ data: { ok: true } });
}));

sistema.get("/auditoria", permitir("auditoria"), asyncHandler(async (req, res) => {
  const p = paginacion(req.query, 100);
  const vacio = (s) => z.preprocess((v) => (v === "" ? undefined : v), s.optional());
  const f = z.object({ accion: vacio(z.string().max(40)), entidad: vacio(z.string().max(40)), usuarioId: vacio(id), desde: vacio(fechaISO), hasta: vacio(fechaISO), q: vacio(z.string().trim().max(80)) }).parse(req.query);
  const args = [f.accion ?? null, f.entidad ?? null, f.usuarioId ?? null, f.desde ?? null, f.hasta ?? null, f.q ? likePattern(f.q) : null];
  const donde = `($1::text IS NULL OR a.accion = $1) AND ($2::text IS NULL OR a.entidad = $2) AND ($3::int IS NULL OR a.usuario_id = $3)
    AND ($4::date IS NULL OR (a.creado_en AT TIME ZONE 'America/Managua')::date >= $4) AND ($5::date IS NULL OR (a.creado_en AT TIME ZONE 'America/Managua')::date <= $5)
    AND ($6::text IS NULL OR translate(lower(concat_ws(' ', a.accion, a.entidad, a.ip::text, a.despues::text, a.detalle::text,
      (SELECT nombres || ' ' || apellidos FROM usuarios WHERE id = a.usuario_id))), 'áéíóúñü', 'aeiounu') LIKE $6)`;
  const [{ rows }, n, opciones] = await Promise.all([
    query(`SELECT a.id, a.accion, a.entidad, a.entidad_id AS "entidadId", a.creado_en AS "creadoEn", a.ip, a.antes, COALESCE(a.despues, a.detalle) AS despues,
             u.nombres || ' ' || u.apellidos AS usuario
           FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id WHERE ${donde} ORDER BY a.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, args),
    query(`SELECT count(*)::int AS n FROM auditoria a WHERE ${donde}`, args),
    query(`SELECT ARRAY(SELECT DISTINCT accion FROM auditoria ORDER BY 1) AS acciones, ARRAY(SELECT DISTINCT entidad FROM auditoria WHERE entidad IS NOT NULL ORDER BY 1) AS entidades,
             (SELECT json_agg(json_build_object('id', id, 'nombre', nombres || ' ' || apellidos) ORDER BY nombres) FROM usuarios) AS usuarios`),
  ]);
  res.json({ data: rows, meta: { ...metaPaginas(n.rows[0].n, p), ...opciones.rows[0] } });
}));

// Mensajes recibidos desde el sitio público
sistema.get("/consultas", permitir("consultas"), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT q.id, q.nombre, q.correo, q.telefono, q.asunto, q.mensaje, q.estado, q.creado_en AS "creadoEn", p.modelo AS producto,
            q.respuesta, q.respondido_en AS "respondidoEn"
     FROM consultas_web q LEFT JOIN productos p ON p.id = q.producto_id WHERE q.estado <> 'archivada' ORDER BY q.creado_en DESC LIMIT 100`);
  res.json({ data: rows });
}));
// Responde al correo que dejó el visitante. Solo se marca como atendido si el correo realmente salió.
sistema.post("/consultas/:id/responder", permitir("consultas"), asyncHandler(async (req, res) => {
  const d = z.object({
    asunto: textoLibre(120, "El asunto").refine((v) => v && v.length >= 3, "Escribe un asunto"),
    mensaje: textoLibre(3000, "La respuesta").refine((v) => v && v.length >= 10, "La respuesta es muy corta (mínimo 10 caracteres)"),
  }).parse(req.body);
  const cid = id.parse(req.params.id);
  const m = (await query("SELECT correo, mensaje FROM consultas_web WHERE id = $1", [cid])).rows[0];
  if (!m) throw new HttpError(404, "Mensaje no encontrado");
  if (!m.correo) throw new HttpError(400, "Esta persona no dejó un correo; respóndele por teléfono o WhatsApp");
  let enviado = false;
  try { enviado = await enviarCorreo({ para: m.correo, asunto: d.asunto, texto: `${d.mensaje}\n\n--- Tu mensaje ---\n${m.mensaje}` }); }
  catch (e) { console.error("correo:", e.message); throw new HttpError(502, "El servidor de correo rechazó el envío. Revisa la contraseña de aplicación o usa Responder desde Gmail."); }
  if (!enviado) throw new HttpError(503, "El envío directo aún no está configurado. Usa Responder desde Gmail.");
  await query("UPDATE consultas_web SET estado = 'atendida', respuesta = $1, respondido_en = now(), respondido_por = $2 WHERE id = $3", [d.mensaje, req.user.id, cid]);
  await auditar(req, "responder_mensaje", "consultas_web", cid);
  res.json({ data: { ok: true } });
}));
sistema.patch("/consultas/:id", permitir("consultas"), asyncHandler(async (req, res) => {
  const estado = z.enum(["nueva", "atendida", "archivada"]).parse(req.body?.estado);
  const r = await query("UPDATE consultas_web SET estado = $1 WHERE id = $2", [estado, id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "Mensaje no encontrado");
  res.json({ data: { ok: true } });
}));
