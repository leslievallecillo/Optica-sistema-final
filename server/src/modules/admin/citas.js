import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { fechaISO, id } from "../../utils/http.js";
import { nombreOpc, textoLibre, textoLibreReq } from "../../utils/validar.js";
import { hoy, turnosDelDia } from "../../utils/fechas.js";
import { permitir, auditar } from "../../middleware/auth.js";

export const citas = Router();
citas.use(permitir("citas"));

citas.get("/profesionales", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, nombres || ' ' || apellidos AS nombre FROM usuarios WHERE activo AND rol IN ('optometrista','administrador') ORDER BY (rol = 'optometrista') DESC, nombres`);
  res.json({ data: rows });
}));

citas.get("/", asyncHandler(async (req, res) => {
  const f = z.object({ desde: fechaISO.default(hoy()), hasta: fechaISO.optional(), profesionalId: id.optional(), estado: z.string().optional() }).parse(req.query);
  const where = ["c.fecha >= $1"]; const args = [f.desde];
  if (f.hasta) { args.push(f.hasta); where.push(`c.fecha <= $${args.length}`); } else where.push("c.fecha <= $1::date + 60");
  if (f.profesionalId) { args.push(f.profesionalId); where.push(`c.optometrista_id = $${args.length}`); }
  if (f.estado) { args.push(f.estado); where.push(`c.estado = $${args.length}`); }
  const { rows } = await query(
    `SELECT c.id, c.fecha, to_char(c.hora, 'HH24:MI') AS hora, c.motivo, c.estado, c.nota, c.beneficiario_nombre AS beneficiario,
            c.cliente_id AS "clienteId", COALESCE(cl.nombre_completo, cl.razon_social) AS cliente, cl.telefono,
            c.optometrista_id AS "profesionalId", u.nombres || ' ' || u.apellidos AS profesional
     FROM citas c JOIN clientes cl ON cl.id = c.cliente_id JOIN usuarios u ON u.id = c.optometrista_id
     WHERE ${where.join(" AND ")} ORDER BY c.fecha, c.hora LIMIT 500`, args);
  res.json({ data: rows });
}));

// Turnos libres de un día para un profesional.
citas.get("/disponibilidad", asyncHandler(async (req, res) => {
  const { fecha, profesionalId } = z.object({ fecha: fechaISO, profesionalId: id }).parse(req.query);
  const ocupados = new Set((await query(
    `SELECT to_char(hora,'HH24:MI') AS h FROM citas WHERE fecha = $1 AND optometrista_id = $2 AND estado IN ('programada','confirmada','atendida')`, [fecha, profesionalId])).rows.map((r) => r.h));
  const pasado = fecha < hoy();
  const turnos = pasado ? [] : turnosDelDia(fecha);
  res.json({ data: turnos.map((h) => ({ hora: h, libre: !ocupados.has(h) })) });
}));

const citaSchema = z.object({
  clienteId: id, profesionalId: id, fecha: fechaISO, hora: z.string().regex(/^\d{2}:\d{2}$/, "Hora no válida"),
  motivo: textoLibreReq(120, "El motivo").transform((v) => v ?? "Examen visual"), beneficiario: nombreOpc({ min: 2, max: 120, etiqueta: "El nombre" }), nota: textoLibre(300, "La nota"),
});

function validarTurno(fecha, hora) {
  if (fecha < hoy()) throw new HttpError(400, "No se pueden agendar citas en fechas pasadas");
  if (!turnosDelDia(fecha).includes(hora))
    throw new HttpError(400, "Fuera de horario. Atendemos de lunes a viernes de 9:00 a 18:00 y sábados de 9:00 a 15:00 (turnos de 30 minutos).");
}
const choque = (e) => { if (e.code === "23505") throw new HttpError(409, "Ese turno ya está ocupado para el profesional elegido"); throw e; };

citas.post("/", asyncHandler(async (req, res) => {
  const d = citaSchema.parse(req.body);
  validarTurno(d.fecha, d.hora);
  try {
    const r = await query(`INSERT INTO citas (cliente_id,optometrista_id,fecha,hora,motivo,beneficiario_nombre,nota,creado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [d.clienteId, d.profesionalId, d.fecha, d.hora, d.motivo, d.beneficiario, d.nota, req.user.id]);
    await auditar(req, "crear", "citas", r.rows[0].id);
    res.status(201).json({ data: { id: r.rows[0].id } });
  } catch (e) { choque(e); }
}));

citas.patch("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const d = z.object({ estado: z.enum(["programada", "confirmada", "atendida", "cancelada", "no_asistio"]).optional(),
    fecha: fechaISO.optional(), hora: z.string().regex(/^\d{2}:\d{2}$/).optional(), nota: textoLibre(300, "La nota") }).parse(req.body);
  const cur = (await query("SELECT fecha::text AS fecha, to_char(hora,'HH24:MI') AS hora FROM citas WHERE id = $1", [cid])).rows[0];
  if (!cur) throw new HttpError(404, "Cita no encontrada");
  const fecha = d.fecha ?? cur.fecha, hora = d.hora ?? cur.hora;
  if (d.fecha || d.hora) validarTurno(fecha, hora);
  try {
    await query("UPDATE citas SET estado = COALESCE($2, estado), fecha = $3, hora = $4, nota = COALESCE($5, nota) WHERE id = $1", [cid, d.estado ?? null, fecha, hora, d.nota]);
  } catch (e) { choque(e); }
  await auditar(req, "editar", "citas", cid, d);
  res.json({ data: { ok: true } });
}));
