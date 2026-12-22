import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { normalizar, likePattern } from "../../utils/text.js";
import { paginacion, metaPaginas, textoOpc, fechaISO, id } from "../../utils/http.js";
import { permitir, auditar } from "../../middleware/auth.js";
import { clienteSchema, conflictoDuplicado, verificarUnicos } from "./clientes.js";
import { cedulaNI, nombreOpc, soloLetras, avPrisma, codigoProducto, textoLibre } from "../../utils/validar.js";

export const expedientes = Router();
expedientes.use(permitir("expedientes"));

const num = (min, max, msg) => z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(min, msg).max(max, msg).nullable());
const ojo = z.object({
  esf: num(-30, 30, "ESF entre -30 y 30"),
  cil: num(-15, 15, "CIL entre -15 y 15"),
  eje: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(0, "EJE entre 0 y 180").max(180, "EJE entre 0 y 180").nullable()),
  add: num(0, 5, "ADD entre 0 y 5"),
  prisma: avPrisma,
  av: avPrisma,
  dp: num(10, 45, "DP entre 10 y 45"),
  alt: num(5, 45, "ALT entre 5 y 45"),
}).default({});

const MATERIALES = ["CR-39", "Policarbonato"];
const expSchema = z.object({
  clienteId: id.optional(),
  cliente: clienteSchema.optional(),                // cliente nuevo, capturado junto con el expediente
  beneficiario: z.object({
    mismo: z.boolean().default(true),
    nombre: nombreOpc({ min: 2, max: 120, etiqueta: "El nombre" }), cedula: cedulaNI, parentesco: textoLibre(40, "El parentesco"),
  }).default({ mismo: true }),
  fechaExamen: fechaISO.optional(),
  od: ojo, oi: ojo,
  tipoLente: z.string().trim().max(40).optional().nullable().transform((v) => v || null),
  materiales: z.array(z.enum(MATERIALES)).max(2).default([]),
  tratamientoId: z.coerce.number().int().positive().optional().nullable(),
  observaciones: soloLetras(1000, "Las observaciones"),
  productoId: z.coerce.number().int().positive().optional().nullable(),
  codigoAro: codigoProducto,
}).superRefine((d, ctx) => {
  if (!d.clienteId && !d.cliente) ctx.addIssue({ code: "custom", path: ["cliente"], message: "Indica el cliente" });
  if (!d.beneficiario.mismo && !d.beneficiario.nombre) ctx.addIssue({ code: "custom", path: ["beneficiario", "nombre"], message: "Escribe el nombre del beneficiario" });
});

const COLS = `e.id, e.numero, e.cliente_id AS "clienteId", COALESCE(c.nombre_completo, c.razon_social) AS cliente,
  c.cedula AS "clienteCedula", c.telefono AS "clienteTelefono", c.direccion AS "clienteDireccion",
  e.beneficiario_nombre AS beneficiario, e.beneficiario_cedula AS "beneficiarioCedula", e.parentesco,
  e.fecha_examen AS "fechaExamen", e.estado, e.renovar_en AS "renovarEn",
  e.tipo_lente AS "tipoLente", tl.nombre AS "tipoLenteNombre", e.materiales, e.tratamiento_id AS "tratamientoId", t.nombre AS tratamiento,
  e.observaciones, e.producto_id AS "productoId", e.codigo_aro AS "codigoAro", p.modelo AS "monturaModelo", p.color AS "monturaColor",
  e.od_esf, e.od_cil, e.od_eje, e.od_add, e.od_prisma, e.od_av, e.od_dp, e.od_alt,
  e.oi_esf, e.oi_cil, e.oi_eje, e.oi_add, e.oi_prisma, e.oi_av, e.oi_dp, e.oi_alt`;
const FROM = `FROM expedientes e JOIN clientes c ON c.id = e.cliente_id
  LEFT JOIN tratamientos t ON t.id = e.tratamiento_id LEFT JOIN tipos_lente tl ON tl.codigo = e.tipo_lente
  LEFT JOIN productos p ON p.id = e.producto_id`;

const forma = (r) => {
  const out = { ...r, od: {}, oi: {} };
  for (const k of ["esf", "cil", "eje", "add", "prisma", "av", "dp", "alt"]) {
    out.od[k] = r[`od_${k}`] != null && !["prisma", "av"].includes(k) ? Number(r[`od_${k}`]) : r[`od_${k}`];
    out.oi[k] = r[`oi_${k}`] != null && !["prisma", "av"].includes(k) ? Number(r[`oi_${k}`]) : r[`oi_${k}`];
    delete out[`od_${k}`]; delete out[`oi_${k}`];
  }
  return out;
};

// Más reciente primero. Una sola barra busca por cliente, beneficiario, cédula, teléfono o número de expediente.
expedientes.get("/", asyncHandler(async (req, res) => {
  const p = paginacion(req.query);
  const f = z.object({
    q: z.string().trim().max(80).optional(),
    estado: z.enum(["abierto", "vendido", "anulado"]).optional(),
    desde: fechaISO.optional(), hasta: fechaISO.optional(),
    clienteId: id.optional(),
    orden: z.enum(["reciente", "antiguo"]).default("reciente"),
  }).parse(req.query);
  const where = ["e.estado <> 'anulado' OR $1::bool"]; const args = [f.estado === "anulado"];
  where[0] = "(e.estado <> 'anulado' OR $1::bool)";
  if (f.q) { args.push(likePattern(f.q)); const n = `$${args.length}`;
    where.push(`(c.busqueda LIKE ${n} OR e.beneficiario_busqueda LIKE ${n} OR lower(e.numero) LIKE ${n})`); }
  if (f.estado) { args.push(f.estado); where.push(`e.estado = $${args.length}`); }
  if (f.desde) { args.push(f.desde); where.push(`e.fecha_examen >= $${args.length}`); }
  if (f.hasta) { args.push(f.hasta); where.push(`e.fecha_examen <= $${args.length}`); }
  if (f.clienteId) { args.push(f.clienteId); where.push(`e.cliente_id = $${args.length}`); }
  const w = where.join(" AND ");
  const dir = f.orden === "reciente" ? "DESC" : "ASC";
  const [{ rows: [{ n }] }, { rows }] = await Promise.all([
    query(`SELECT count(*)::int AS n FROM expedientes e JOIN clientes c ON c.id = e.cliente_id WHERE ${w}`, args),
    query(`SELECT e.id, e.numero, e.cliente_id AS "clienteId", COALESCE(c.nombre_completo, c.razon_social) AS cliente, c.telefono AS "clienteTelefono",
             e.beneficiario_nombre AS beneficiario, e.fecha_examen AS "fechaExamen", e.estado, e.renovar_en AS "renovarEn",
             tl.nombre AS "tipoLenteNombre", t.nombre AS tratamiento, e.codigo_aro AS "codigoAro"
           FROM expedientes e JOIN clientes c ON c.id = e.cliente_id
           LEFT JOIN tratamientos t ON t.id = e.tratamiento_id LEFT JOIN tipos_lente tl ON tl.codigo = e.tipo_lente
           WHERE ${w} ORDER BY e.fecha_examen ${dir}, e.id ${dir} LIMIT ${p.limit} OFFSET ${p.offset}`, args),
  ]);
  res.json({ data: rows, meta: metaPaginas(n, p) });
}));

expedientes.get("/:id", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT ${COLS} ${FROM} WHERE e.id = $1`, [id.parse(req.params.id)]);
  if (!rows[0]) throw new HttpError(404, "Expediente no encontrado");
  res.json({ data: forma(rows[0]) });
}));

async function resolverReferencias(client, d) {
  if (d.tipoLente) {
    const ok = await client.query("SELECT 1 FROM tipos_lente WHERE codigo = $1", [d.tipoLente]);
    if (!ok.rowCount) throw new HttpError(400, "Tipo de lente no válido");
  }
  let productoId = d.productoId ?? null;
  // Si digitó un código de aro que existe en inventario, se enlaza automáticamente.
  if (!productoId && d.codigoAro) {
    const r = await client.query("SELECT id FROM productos WHERE lower(codigo) = lower($1) AND activo", [d.codigoAro]);
    productoId = r.rows[0]?.id ?? null;
  }
  return productoId;
}

const valoresOjo = (o) => [o.esf, o.cil, o.eje, o.add, o.prisma, o.av, o.dp, o.alt];

expedientes.post("/", asyncHandler(async (req, res) => {
  const d = expSchema.parse(req.body);
  const out = await tx(async (client) => {
    let clienteId = d.clienteId;
    let nombreCliente, cedulaCliente;
    if (!clienteId) {
      const c = d.cliente;
      if (c.cedula) {   // si la cédula ya existe, se reutiliza el cliente
        const ya = await client.query("SELECT id FROM clientes WHERE cedula = $1 AND activo", [c.cedula]);
        clienteId = ya.rows[0]?.id;
      }
      if (!clienteId) {
        await verificarUnicos(client, c);
        try {
          const r = await client.query(
            `INSERT INTO clientes (tipo,nombre_completo,cedula,razon_social,ruc,direccion,telefono,correo,busqueda)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
            [c.tipo, c.nombreCompleto, c.cedula, c.razonSocial, c.ruc, c.direccion, c.telefono, c.correo,
             normalizar(c.nombreCompleto, c.razonSocial, c.cedula, c.ruc, c.telefono)]);
          clienteId = r.rows[0].id;
        } catch (e) { await conflictoDuplicado(e); }
      }
    }
    const cli = (await client.query("SELECT COALESCE(nombre_completo, razon_social) AS nombre, cedula FROM clientes WHERE id = $1", [clienteId])).rows[0];
    if (!cli) throw new HttpError(404, "Cliente no encontrado");
    nombreCliente = cli.nombre; cedulaCliente = cli.cedula;
    const b = d.beneficiario;
    const bNombre = b.mismo ? nombreCliente : b.nombre;
    const bCedula = b.mismo ? cedulaCliente : b.cedula;
    const productoId = await resolverReferencias(client, d);
    const meses = Number((await client.query("SELECT valor FROM configuracion WHERE clave = 'renovacion_meses'")).rows[0]?.valor ?? 12);
    const fecha = d.fechaExamen ?? new Date().toISOString().slice(0, 10);
    const r = await client.query(
      `INSERT INTO expedientes (cliente_id, beneficiario_nombre, beneficiario_cedula, parentesco, beneficiario_busqueda, fecha_examen, optometrista_id,
         od_esf,od_cil,od_eje,od_add,od_prisma,od_av,od_dp,od_alt, oi_esf,oi_cil,oi_eje,oi_add,oi_prisma,oi_av,oi_dp,oi_alt,
         tipo_lente, materiales, tratamiento_id, observaciones, producto_id, codigo_aro, renovar_en, creado_por)
       VALUES ($1,$2,$3,$4,$5,$6::date,$7, $8,$9,$10,$11,$12,$13,$14,$15, $16,$17,$18,$19,$20,$21,$22,$23, $24,$25,$26,$27,$28,$29,
               $6::date + ($30 || ' months')::interval, $7)
       RETURNING id, numero`,
      [clienteId, bNombre, bCedula, b.mismo ? null : b.parentesco, normalizar(bNombre, bCedula), fecha, req.user.rol === "optometrista" ? req.user.id : null,
       ...valoresOjo(d.od), ...valoresOjo(d.oi),
       d.tipoLente, d.materiales, d.tratamientoId ?? null, d.observaciones, productoId, d.codigoAro, String(meses)]);
    await auditar(req, "crear", "expedientes", r.rows[0].id, { numero: r.rows[0].numero }, client);
    return r.rows[0];
  });
  res.status(201).json({ data: out });
}));

expedientes.put("/:id", asyncHandler(async (req, res) => {
  const eid = id.parse(req.params.id);
  const d = expSchema.parse({ ...req.body, clienteId: req.body.clienteId ?? 1 });   // el cliente no cambia al editar
  await tx(async (client) => {
    const cur = (await client.query("SELECT estado, cliente_id, fecha_examen FROM expedientes WHERE id = $1 FOR UPDATE", [eid])).rows[0];
    if (!cur) throw new HttpError(404, "Expediente no encontrado");
    if (cur.estado === "vendido") throw new HttpError(409, "Este expediente ya está vendido y no se puede modificar");
    const b = d.beneficiario;
    const cli = (await client.query("SELECT COALESCE(nombre_completo, razon_social) AS nombre, cedula FROM clientes WHERE id = $1", [cur.cliente_id])).rows[0];
    const bNombre = b.mismo ? cli.nombre : b.nombre;
    const bCedula = b.mismo ? cli.cedula : b.cedula;
    const productoId = await resolverReferencias(client, d);
    const meses = Number((await client.query("SELECT valor FROM configuracion WHERE clave = 'renovacion_meses'")).rows[0]?.valor ?? 12);
    const fecha = d.fechaExamen ?? cur.fecha_examen;
    await client.query(
      `UPDATE expedientes SET beneficiario_nombre=$1, beneficiario_cedula=$2, parentesco=$3, beneficiario_busqueda=$4, fecha_examen=$5::date,
         od_esf=$6,od_cil=$7,od_eje=$8,od_add=$9,od_prisma=$10,od_av=$11,od_dp=$12,od_alt=$13,
         oi_esf=$14,oi_cil=$15,oi_eje=$16,oi_add=$17,oi_prisma=$18,oi_av=$19,oi_dp=$20,oi_alt=$21,
         tipo_lente=$22, materiales=$23, tratamiento_id=$24, observaciones=$25, producto_id=$26, codigo_aro=$27,
         renovar_en=$5::date + ($28 || ' months')::interval, actualizado_en=now() WHERE id=$29`,
      [bNombre, bCedula, b.mismo ? null : b.parentesco, normalizar(bNombre, bCedula), fecha,
       ...valoresOjo(d.od), ...valoresOjo(d.oi), d.tipoLente, d.materiales, d.tratamientoId ?? null, d.observaciones, productoId, d.codigoAro, String(meses), eid]);
    await auditar(req, "editar", "expedientes", eid, null, client);
  });
  res.json({ data: { id: eid } });
}));

expedientes.delete("/:id", asyncHandler(async (req, res) => {
  const eid = id.parse(req.params.id);
  const r = await query("UPDATE expedientes SET estado = 'anulado' WHERE id = $1 AND estado = 'abierto'", [eid]);
  if (!r.rowCount) throw new HttpError(409, "Solo se pueden anular expedientes abiertos");
  await auditar(req, "anular", "expedientes", eid);
  res.json({ data: { ok: true } });
}));
