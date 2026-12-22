import { query } from "../db/pool.js";
import { HttpError } from "../utils/httpError.js";
import { sha256 } from "../utils/password.js";
import { env } from "../config/env.js";

export const COOKIE = "optica_sid";
export const SESSION_HOURS = 12;

// Qué roles pueden usar cada módulo del sistema.
export const PERMISOS = {
  inicio: ["administrador", "gerente", "optometrista", "vendedor"],
  dashboard: ["administrador", "gerente"],
  clientes: ["administrador", "gerente", "optometrista", "vendedor"],
  expedientes: ["administrador", "gerente", "optometrista", "vendedor"],
  citas: ["administrador", "optometrista", "vendedor"],
  ventas: ["administrador", "gerente", "vendedor"],
  entregas: ["administrador", "gerente", "vendedor"],
  inventario: ["administrador", "gerente", "vendedor"],
  inventario_editar: ["administrador", "gerente"],
  compras: ["administrador", "gerente"],
  consultas: ["administrador", "vendedor"],
  configuracion: ["administrador", "gerente"],
  reportes: ["administrador", "gerente"],
  contabilidad: ["administrador", "gerente"],
  usuarios: ["administrador"],
  auditoria: ["administrador"],
};

export function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map((c) => c.trim().split("=").map(decodeURIComponent)).filter((p) => p[0]));
}

export function setSessionCookie(res, token) {
  const parts = [`${COOKIE}=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${SESSION_HOURS * 3600}`];
  if (env.isProd) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}
export const clearSessionCookie = (res) =>
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${env.isProd ? "; Secure" : ""}`);

// Carga req.user a partir de la cookie de sesión.
export async function cargarSesion(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) {
      const { rows } = await query(
        `SELECT u.id, u.nombres, u.apellidos, u.email, u.rol, u.avatar_url AS "avatarUrl", u.debe_cambiar_password AS "debeCambiarPassword", s.id AS "sesionId"
         FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
         WHERE s.token_hash = $1 AND NOT s.revocada AND s.expira_en > now() AND u.activo`, [sha256(token)]);
      req.user = rows[0] ?? null;
    }
    next();
  } catch (e) { next(e); }
}

// Defensa CSRF adicional: las peticiones que modifican datos deben traer esta cabecera (no la puede enviar un formulario ajeno).
export function exigirCabeceraAjax(req, res, next) {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers["x-requested-with"] !== "optica") {
    return next(new HttpError(403, "Petición no permitida"));
  }
  next();
}

export const requireAuth = (req, res, next) =>
  req.user ? next() : next(new HttpError(401, "Inicia sesión para continuar"));

export const permitir = (modulo) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, "Inicia sesión para continuar"));
  if (!PERMISOS[modulo]?.includes(req.user.rol)) return next(new HttpError(403, "No tienes permiso para esta acción"));
  next();
};

export async function auditar(req, accion, entidad, entidadId, detalle, client) {
  const q = client ?? { query };
  await q.query(
    "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, detalle, ip) VALUES ($1,$2,$3,$4,$5,$6)",
    [req.user?.id ?? null, accion, entidad, entidadId == null ? null : String(entidadId), detalle ? JSON.stringify(detalle) : null, req.ip]);
}
