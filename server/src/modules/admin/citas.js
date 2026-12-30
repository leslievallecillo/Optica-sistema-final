import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { fechaISO, id } from "../../utils/http.js";
import { nombreOpc, textoLibre, textoLibreReq } from "../../utils/validar.js";
import { hoy, turnosDelDia } from "../../utils/fechas.js";
import { permitir } from "../../middleware/auth.js";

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
  const ahora = new Date().toLocaleTimeString("en-GB", { timeZone: "America/Managua", hour: "2-digit", minute: "2-digit" });
  if (fecha === hoy() && hora <= ahora) throw new HttpError(400, "Esa hora de hoy ya pasó");
  if (!turnosDelDia(fecha).includes(hora))
    throw new HttpError(400, "Fuera de horario. Atendemos de lunes a viernes de 9:00 a 18:00 y sábados de 9:00 a 15:00 (turnos de 30 minutos).");
}
const choque = (e) => { if (e.code === "23505") throw new HttpError(409, "Ese turno ya está ocupado para el profesional elegido"); throw e; };

citas.post("/", asyncHandler(async (req, res) => {
  const d = citaSchema.parse(req.body);
  validarTurno(d.fecha, d.hora);
  if (!(await query("SELECT 1 FROM clientes WHERE id = $1 AND activo", [d.clienteId])).rowCount) throw new HttpError(400, "El cliente no existe o está dado de baja");
  if (!(await query("SELECT 1 FROM usuarios WHERE id = $1 AND activo AND rol IN ('optometrista','administrador')", [d.profesionalId])).rowCount)
    throw new HttpError(400, "Elige un optometrista activo");
  try {
    const r = await query(`INSERT INTO citas (cliente_id,optometrista_id,fecha,hora,motivo,beneficiario_nombre,nota,creado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [d.clienteId, d.profesionalId, d.fecha, d.hora, d.motivo, d.beneficiario, d.nota, req.user.id]);
    res.status(201).json({ data: { id: r.rows[0].id } });
  } catch (e) { choque(e); }
}));

citas.patch("/:id", asyncHandler(async (req, res) => {
  const cid = id.parse(req.params.id);
  const d = z.object({ estado: z.enum(["programada", "confirmada", "atendida", "cancelada", "no_asistio"]).optional(),
    fecha: fechaISO.optional(), hora: z.string().regex(/^\d{2}:\d{2}$/).optional(), nota: textoLibre(300, "La nota"),
    profesionalId: id.optional(), motivo: textoLibre(120, "El motivo") }).parse(req.body);
  const cur = (await query("SELECT fecha::text AS fecha, to_char(hora,'HH24:MI') AS hora, estado FROM citas WHERE id = $1", [cid])).rows[0];
  if (!cur) throw new HttpError(404, "Cita no encontrada");
  const fecha = d.fecha ?? cur.fecha, hora = d.hora ?? cur.hora;
  if (d.fecha || d.hora) {
    if (["atendida", "cancelada", "no_asistio"].includes(cur.estado)) throw new HttpError(409, "Esa cita ya está cerrada; agenda una nueva");
    validarTurno(fecha, hora);
  }
  try {
    await query("UPDATE citas SET estado = COALESCE($2, estado), fecha = $3, hora = $4, nota = COALESCE($5, nota), optometrista_id = COALESCE($6, optometrista_id), motivo = COALESCE($7, motivo) WHERE id = $1",
      [cid, d.estado ?? null, fecha, hora, d.nota, d.profesionalId ?? null, d.motivo ?? null]);
  } catch (e) { choque(e); }
  res.json({ data: { ok: true } });
}));
