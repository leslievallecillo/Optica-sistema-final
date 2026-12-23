import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { hashPassword } from "../../utils/password.js";
import { paginacion, metaPaginas, id } from "../../utils/http.js";
import { hoy } from "../../utils/fechas.js";
import { permitir, auditar } from "../../middleware/auth.js";
import { nombrePersona, correoValido, textoReq } from "../../utils/validar.js";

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

// Pantalla de inicio: solo próxima cita y renovaciones.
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
  res.json({ data: { proximasCitas: citas.rows, renovaciones: renov.rows } });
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
    await auditar(req, "crear", "usuarios", r.rows[0].id, { rol: d.rol });
    res.status(201).json({ data: { id: r.rows[0].id } });
  } catch (e) { if (e.code === "23505") throw new HttpError(409, "Ya existe un usuario con ese correo"); throw e; }
}));
sistema.put("/usuarios/:id", permitir("usuarios"), asyncHandler(async (req, res) => {
  const uid = id.parse(req.params.id);
  const d = usuarioSchema.extend({ activo: z.boolean().default(true), password: passwordSchema.optional().or(z.literal("")) }).parse(req.body);
  if (uid === req.user.id && (!d.activo || d.rol !== "administrador")) throw new HttpError(400, "No puedes desactivarte ni quitarte el rol de administrador");
  try {
    await query("UPDATE usuarios SET nombres=$1, apellidos=$2, email=$3, rol=$4, activo=$5 WHERE id=$6", [d.nombres, d.apellidos, d.email, d.rol, d.activo, uid]);
  } catch (e) { if (e.code === "23505") throw new HttpError(409, "Ya existe un usuario con ese correo"); throw e; }
  if (d.password) await query("UPDATE usuarios SET password_hash=$1, debe_cambiar_password=true, intentos_fallidos=0, bloqueado_hasta=NULL WHERE id=$2", [hashPassword(d.password), uid]);
  if (!d.activo || d.password) await query("UPDATE sesiones SET revocada = true WHERE usuario_id = $1", [uid]);
  await auditar(req, "editar", "usuarios", uid, { rol: d.rol, activo: d.activo, nuevaPassword: !!d.password });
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
  const accion = z.string().max(40).optional().parse(req.query.accion) || null;
  const [{ rows }, n] = await Promise.all([
    query(`SELECT a.id, a.accion, a.entidad, a.entidad_id AS "entidadId", a.creado_en AS "creadoEn", a.ip, u.nombres || ' ' || u.apellidos AS usuario
           FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id WHERE ($1::text IS NULL OR a.accion = $1) ORDER BY a.id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, [accion]),
    query("SELECT count(*)::int AS n FROM auditoria WHERE ($1::text IS NULL OR accion = $1)", [accion]),
  ]);
  res.json({ data: rows, meta: metaPaginas(n.rows[0].n, p) });
}));

// Mensajes recibidos desde el sitio público
sistema.get("/consultas", permitir("consultas"), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT q.id, q.nombre, q.correo, q.telefono, q.asunto, q.mensaje, q.estado, q.creado_en AS "creadoEn", p.modelo AS producto
     FROM consultas_web q LEFT JOIN productos p ON p.id = q.producto_id WHERE q.estado <> 'archivada' ORDER BY q.creado_en DESC LIMIT 100`);
  res.json({ data: rows });
}));
sistema.patch("/consultas/:id", permitir("consultas"), asyncHandler(async (req, res) => {
  const estado = z.enum(["nueva", "atendida", "archivada"]).parse(req.body?.estado);
  await query("UPDATE consultas_web SET estado = $1 WHERE id = $2", [estado, id.parse(req.params.id)]);
  res.json({ data: { ok: true } });
}));
