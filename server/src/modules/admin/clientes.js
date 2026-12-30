import { hoy } from "../../utils/fechas.js";
import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { normalizar, likePattern } from "../../utils/text.js";
import { paginacion, metaPaginas, textoOpc, id } from "../../utils/http.js";
import { permitir } from "../../middleware/auth.js";
import { cedulaNI, telefonoNI, correoValido, nombreOpc, nombreEmpresa, direccion, rucNI, textoLibre, opcional } from "../../utils/validar.js";

export const clientes = Router();
clientes.use(permitir("clientes"));

export const clienteSchema = z.object({
  tipo: z.enum(["natural", "juridico"]).default("natural"),
  nombreCompleto: nombreOpc({ min: 2, max: 120, etiqueta: "El nombre" }),
  cedula: cedulaNI,
  razonSocial: opcional(nombreEmpresa),
  ruc: rucNI,
  giroNegocio: textoLibre(120, "El giro del negocio"),
  representanteLegal: nombreOpc({ min: 2, max: 120, etiqueta: "El representante" }),
  esAfiliada: z.boolean().default(false),
  descuentoCorporativo: z.coerce.number().min(0).max(100).default(0),
  direccion,
  telefono: telefonoNI,
  empresaId: z.preprocess((v) => (v === "" || v == null ? null : v), id.nullable()).default(null),
  correo: correoValido,
}).superRefine((d, ctx) => {
  const falta = (path, message) => ctx.addIssue({ code: "custom", path: [path], message });
  if (!d.telefono) falta("telefono", "Escribe el teléfono");
  if (!d.direccion) falta("direccion", "Escribe la dirección");
  if (d.tipo === "natural" && !d.cedula) falta("cedula", "Escribe la cédula");
  if (d.tipo === "juridico" && !d.ruc) falta("ruc", "Escribe el RUC");
  if (d.tipo === "natural" && (!d.nombreCompleto || d.nombreCompleto.length < 3))
    ctx.addIssue({ code: "custom", path: ["nombreCompleto"], message: "Escribe el nombre completo" });
  if (d.tipo === "juridico" && d.empresaId) ctx.addIssue({ code: "custom", path: ["empresaId"], message: "Una empresa no puede pertenecer a otra" });
  if (d.tipo === "juridico" && !d.razonSocial)
    ctx.addIssue({ code: "custom", path: ["razonSocial"], message: "Escribe el nombre de la empresa" });
});

const COLS = `id, tipo, nombre_completo AS "nombreCompleto", cedula, razon_social AS "razonSocial", ruc,
  giro_negocio AS "giroNegocio", representante_legal AS "representanteLegal", es_afiliada AS "esAfiliada",
  descuento_corporativo::float AS "descuentoCorporativo", direccion, telefono, correo, activo,
  COALESCE(nombre_completo, razon_social) AS nombre, creado_en AS "creadoEn", empresa_id AS "empresaId",
  (SELECT COALESCE(e.razon_social, e.nombre_completo) FROM clientes e WHERE e.id = clientes.empresa_id) AS empresa`;

const params = (d) => [d.tipo, d.nombreCompleto, d.cedula, d.razonSocial, d.ruc, d.giroNegocio, d.representanteLegal,
  d.esAfiliada, d.descuentoCorporativo, d.direccion, d.telefono, d.correo,
  normalizar(d.nombreCompleto, d.razonSocial, d.cedula, d.ruc, d.telefono), d.tipo === "natural" ? d.empresaId : null];

async function validarEmpresa(empresaId) {
  if (!empresaId) return;
  const e = (await query("SELECT 1 FROM clientes WHERE id = $1 AND tipo = 'juridico' AND activo", [empresaId])).rowCount;
  if (!e) throw new HttpError(400, "La empresa elegida no existe");
}

const DUP = [["cedula", "cedula", "Esa cédula ya pertenece a otro cliente"], ["ruc", "ruc", "Ese RUC ya pertenece a otra empresa"],
  ["telefono", "telefono", "Ese teléfono ya pertenece a otro cliente"], ["correo", "lower(correo)", "Ese correo ya pertenece a otro cliente"]];

// Cédula, RUC, teléfono y correo no pueden repetirse entre clientes activos. Devuelve un error por campo.
export async function verificarUnicos(exec, d, excluirId = null) {
  const details = [];
  for (const [campo, col, mensaje] of DUP) {
    if (!d[campo]) continue;
    const valor = campo === "correo" ? d[campo].toLowerCase() : d[campo];
    const r = await exec.query(`SELECT 1 FROM clientes WHERE ${col} = $1 AND activo AND ($2::int IS NULL OR id <> $2) LIMIT 1`, [valor, excluirId]);
    if (r.rowCount) details.push({ field: campo, message: mensaje });
  }
  if (details.length) throw new HttpError(409, details.map((x) => x.message).join(". "), details);
}

export async function conflictoDuplicado(e) {
  if (e.code === "23505") throw new HttpError(409, "Ya existe un cliente con alguno de esos datos (cédula, RUC, teléfono o correo)");
  throw e;
}

const INSERT = `INSERT INTO clientes (tipo,nombre_completo,cedula,razon_social,ruc,giro_negocio,representante_legal,es_afiliada,descuento_corporativo,direccion,telefono,correo,busqueda,empresa_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`;

// Un cliente nuevo nace con su expediente (vacío, listo para llenar el examen).
export async function crearExpedienteInicial(client, clienteId, nombre, cedula, usuario) {
  const r = await client.query(
    `INSERT INTO expedientes (cliente_id, beneficiario_nombre, beneficiario_cedula, beneficiario_busqueda, optometrista_id, creado_por)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, numero`, [clienteId, nombre, cedula, normalizar(nombre, cedula), usuario?.rol === "optometrista" ? usuario.id : null, usuario?.id ?? null]);
  return r.rows[0];
}

clientes.get("/", asyncHandler(async (req, res) => {
  const p = paginacion(req.query);
  const { q, tipo } = z.object({ q: z.string().trim().max(80).optional(), tipo: z.enum(["natural", "juridico"]).optional(), anulados: z.enum(["1"]).optional() }).parse(req.query);
  const where = [req.query.anulados === "1" ? "NOT activo" : "activo"]; const args = [];
  if (q) { args.push(likePattern(q)); where.push(`busqueda LIKE $${args.length}`); }
  if (tipo) { args.push(tipo); where.push(`tipo = $${args.length}`); }
  const w = where.join(" AND ");
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM clientes WHERE ${w}`, args),
    query(`SELECT ${COLS}, (SELECT count(*)::int FROM clientes p WHERE p.empresa_id = clientes.id AND p.activo) AS personas FROM clientes WHERE ${w} ORDER BY creado_en DESC, id DESC LIMIT ${p.limit} OFFSET ${p.offset}`, args),
  ]);
  res.json({ data: rows, meta: metaPaginas(n, p) });
}));

// Búsqueda rápida para selectores (ventas, citas): nombre, cédula o RUC.
clientes.get("/buscar", asyncHandler(async (req, res) => {
  const q = z.string().trim().min(1).max(80).parse(req.query.q);
  const { rows } = await query(
    `SELECT id, tipo, COALESCE(nombre_completo, razon_social) AS nombre, COALESCE(cedula, ruc) AS documento, telefono,
            (CASE WHEN es_afiliada THEN descuento_corporativo ELSE COALESCE((SELECT e.descuento_corporativo FROM clientes e WHERE e.id = clientes.empresa_id AND e.es_afiliada), 0) END)::float AS "descuentoCorporativo",
            (es_afiliada OR EXISTS (SELECT 1 FROM clientes e WHERE e.id = clientes.empresa_id AND e.es_afiliada)) AS "esAfiliada", tipo,
            (SELECT COALESCE(e.razon_social, e.nombre_completo) FROM clientes e WHERE e.id = clientes.empresa_id) AS empresa
     FROM clientes WHERE activo AND busqueda LIKE $1 ${req.query.tipo === "juridico" ? "AND tipo = 'juridico'" : ""} ORDER BY nombre_completo, razon_social LIMIT 10`, [likePattern(q)]);
  res.json({ data: rows });
}));

// Historial de pedidos: cada expediente con su lente, sus medidas y la venta en que se compró.
clientes.get("/:id/historial", asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT e.id, e.numero, e.beneficiario_nombre AS beneficiario, e.fecha_examen AS "fechaExamen", e.estado, tl.nombre AS "tipoLente",
            e.materiales, t.nombre AS tratamiento, e.codigo_aro AS montura,
            concat_ws('  ', 'Esf ' || e.od_esf, 'Cil ' || e.od_cil, 'Eje ' || e.od_eje, 'Add ' || e.od_add, 'DP ' || e.od_dp) AS od,
            concat_ws('  ', 'Esf ' || e.oi_esf, 'Cil ' || e.oi_cil, 'Eje ' || e.oi_eje, 'Add ' || e.oi_add, 'DP ' || e.oi_dp) AS oi,
            (SELECT json_build_object('id', v.id, 'numero', v.numero, 'fecha', v.fecha, 'precio', i.subtotal::float)
               FROM venta_items i JOIN ventas v ON v.id = i.venta_id WHERE i.expediente_id = e.id AND v.estado <> 'anulada' ORDER BY v.fecha DESC, v.id DESC LIMIT 1) AS venta
     FROM expedientes e LEFT JOIN tipos_lente tl ON tl.codigo = e.tipo_lente LEFT JOIN tratamientos t ON t.id = e.tratamiento_id
     WHERE e.cliente_id = $1 AND e.estado <> 'anulado' ORDER BY e.fecha_examen DESC, e.id DESC LIMIT 30`, [id.parse(req.params.id)]);
  res.json({ data: rows });
}));

clientes.get("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const { rows } = await query(`SELECT ${COLS} FROM clientes WHERE id = $1`, [cid]);
  if (!rows[0]) throw new HttpError(404, "Cliente no encontrado");
  const [exp, ventas, personas] = await Promise.all([
    query(`SELECT id, numero, beneficiario_nombre AS beneficiario, fecha_examen AS "fechaExamen", estado, renovar_en AS "renovarEn"
           FROM expedientes WHERE cliente_id = $1 ORDER BY fecha_examen DESC, id DESC LIMIT 20`, [cid]),
    query(`SELECT id, numero, fecha, total::float, pagado::float, estado FROM ventas WHERE cliente_id = $1 ORDER BY fecha DESC, id DESC LIMIT 20`, [cid]),
    query(`SELECT id, nombre_completo AS nombre, cedula, telefono FROM clientes WHERE empresa_id = $1 AND activo ORDER BY nombre_completo`, [cid]),
  ]);
  res.json({ data: { ...rows[0], expedientes: exp.rows, ventas: ventas.rows, personas: personas.rows } });
}));

// Personas que pertenecen a una empresa, con barra de búsqueda.
clientes.get("/:id/personas", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const q = z.string().trim().max(80).optional().parse(req.query.q);
  const args = [cid]; let w = "empresa_id = $1 AND activo";
  if (q) { args.push(likePattern(q)); w += ` AND busqueda LIKE $${args.length}`; }
  const { rows } = await query(`SELECT id, nombre_completo AS nombre, cedula, telefono, correo FROM clientes WHERE ${w} ORDER BY nombre_completo LIMIT 100`, args);
  res.json({ data: rows });
}));

clientes.post("/", asyncHandler(async (req, res) => {
  const d = clienteSchema.parse(req.body);
  await validarEmpresa(d.tipo === "natural" ? d.empresaId : null);
  try {
    const out = await tx(async (client) => {
      await verificarUnicos(client, d);
      const { rows } = await client.query(INSERT, params(d));
      const expediente = d.tipo === "natural" ? await crearExpedienteInicial(client, rows[0].id, d.nombreCompleto, d.cedula, req.user) : null;
      return { id: rows[0].id, expedienteId: expediente?.id ?? null, expediente: expediente?.numero ?? null };
    });
    res.status(201).json({ data: out });
  } catch (e) { await conflictoDuplicado(e); }
}));

clientes.put("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const d = clienteSchema.parse(req.body);
  if (d.empresaId === cid) throw new HttpError(400, "Una persona no puede pertenecer a sí misma");
  await validarEmpresa(d.tipo === "natural" ? d.empresaId : null);
  if (!(await query("SELECT 1 FROM clientes WHERE id = $1 AND activo", [cid])).rowCount) throw new HttpError(404, "Cliente no encontrado");
  await verificarUnicos({ query }, d, cid);
  try {
    const { rowCount } = await query(
      `UPDATE clientes SET tipo=$1,nombre_completo=$2,cedula=$3,razon_social=$4,ruc=$5,giro_negocio=$6,representante_legal=$7,
        es_afiliada=$8,descuento_corporativo=$9,direccion=$10,telefono=$11,correo=$12,busqueda=$13,empresa_id=$14,actualizado_en=now() WHERE id=$15`, [...params(d), cid]);
    if (!rowCount) throw new HttpError(404, "Cliente no encontrado");
    res.json({ data: { id: cid } });
  } catch (e) { await conflictoDuplicado(e); }
}));

const VENDIDO = "EXISTS (SELECT 1 FROM venta_items i JOIN ventas v ON v.id = i.venta_id WHERE i.expediente_id = expedientes.id AND v.estado <> 'anulada')";

// Todo lo que el negocio debe saber antes de anular a un cliente.
async function impacto(db, cid) {
  const [ventas, expedientes, citas] = await Promise.all([
    db.query(`SELECT v.id, v.numero, v.fecha, v.total::float, (v.total - v.pagado)::float AS saldo,
        (SELECT count(*)::int FROM ordenes_lente o JOIN venta_items i ON i.id = o.venta_item_id WHERE i.venta_id = v.id AND o.estado NOT IN ('entregado','cancelado')) AS "sinEntregar"
      FROM ventas v WHERE v.cliente_id = $1 AND v.estado <> 'anulada' ORDER BY v.fecha DESC, v.id DESC`, [cid]),
    db.query("SELECT id, numero FROM expedientes WHERE cliente_id = $1 AND estado <> 'anulado' ORDER BY id DESC", [cid]),
    db.query("SELECT id, fecha, to_char(hora, 'HH24:MI') AS hora FROM citas WHERE cliente_id = $1 AND estado IN ('programada','confirmada') AND fecha >= $2 ORDER BY fecha, hora", [cid, hoy()]),
  ]);
  return { ventas: ventas.rows, expedientes: expedientes.rows, citas: citas.rows };
}
const puedeConVentas = (rol) => ["administrador", "gerente"].includes(rol);

clientes.get("/:id/impacto", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const d = await impacto({ query }, cid);
  res.json({ data: { ...d, permitido: d.ventas.length === 0 || puedeConVentas(req.user.rol) } });
}));

// Baja lógica: se anulan sus expedientes y citas pendientes. Las ventas no se tocan: se anulan desde Ventas.
clientes.delete("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  await tx(async (db) => {
    const r = await db.query("UPDATE clientes SET activo = false WHERE id = $1 AND activo", [cid]);
    if (!r.rowCount) throw new HttpError(404, "Cliente no encontrado");
    const d = await impacto(db, cid);
    if (d.ventas.length && !puedeConVentas(req.user.rol)) throw new HttpError(403, "Este cliente tiene ventas: solo un administrador o gerente puede anularlo");
    await db.query("UPDATE expedientes SET estado = 'anulado', anulado_con_cliente = true WHERE cliente_id = $1 AND estado <> 'anulado'", [cid]);
    await db.query("UPDATE citas SET estado = 'cancelada' WHERE cliente_id = $1 AND estado IN ('programada','confirmada') AND fecha >= $2", [cid, hoy()]);
  });
  res.json({ data: { ok: true } });
}));

clientes.post("/:id/activar", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  await tx(async (db) => {
    const r = await db.query("UPDATE clientes SET activo = true WHERE id = $1 AND NOT activo", [cid]).catch((e) => {
      if (e.code === "23505") throw new HttpError(409, "No se puede activar: otro cliente activo ya usa esa cédula, RUC, teléfono o correo");
      throw e;
    });
    if (!r.rowCount) throw new HttpError(404, "Cliente no encontrado");
    // vuelven los expedientes que se anularon con él; las citas canceladas se agendan de nuevo
    await db.query(`UPDATE expedientes SET estado = CASE WHEN ${VENDIDO} THEN 'vendido' ELSE 'abierto' END, anulado_con_cliente = false
      WHERE cliente_id = $1 AND anulado_con_cliente AND estado = 'anulado'`, [cid]);
  });
  res.json({ data: { ok: true } });
}));
