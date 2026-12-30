import { query } from "../db/pool.js";
import { HttpError } from "../utils/httpError.js";
import { sha256 } from "../utils/password.js";
import { env } from "../config/env.js";

export const COOKIE = "optica_sid";
export const SESSION_HOURS = 8;          // duración máxima de una sesión, aunque se use todo el tiempo
export const INACTIVIDAD_MIN = 30;       // minutos sin usar el sistema antes de cerrarla

const MENSAJES_CIERRE = {
  otro_dispositivo: "Tu sesión se cerró porque se inició sesión con tu usuario en otro dispositivo.",
  inactividad: "Tu sesión se cerró por inactividad. Vuelve a iniciar sesión.",
  vencida: "Tu sesión venció. Vuelve a iniciar sesión.",
};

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
  caja: ["administrador", "gerente", "vendedor"],
  usuarios: ["administrador"],
  auditoria: ["administrador"],
};

export function parseCookies(header = "") {
  const leer = (v) => { try { return decodeURIComponent(v); } catch { return ""; } };
  return Object.fromEntries(header.split(";").map((c) => c.trim().split("=").map(leer)).filter((p) => p[0]));
}

export function setSessionCookie(res, token) {
  // Cookie de sesión (sin Max-Age): se borra al cerrar el navegador. El servidor además la vence por tiempo e inactividad.
  const parts = [`${COOKIE}=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "SameSite=Strict"];
  if (env.isProd) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}
export const clearSessionCookie = (res) =>
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${env.isProd ? "; Secure" : ""}`);

// Carga req.user a partir de la cookie de sesión. Una sesión sirve solo si no fue cerrada, no venció
// y se usó en los últimos INACTIVIDAD_MIN minutos. Las consultas de "latido" (x-latido: 1) no cuentan como actividad.
export async function cargarSesion(req, res, next) {
  try {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) {
      const { rows } = await query(
        `SELECT u.id, u.nombres, u.apellidos, u.email, u.rol, u.avatar_url AS "avatarUrl", u.debe_cambiar_password AS "debeCambiarPassword", s.id AS "sesionId",
                s.revocada, s.motivo_cierre AS motivo, s.expira_en > now() AS vigente,
                s.ultima_actividad > now() - ($2 || ' minutes')::interval AS activa,
                s.ultima_actividad < now() - interval '30 seconds' AS tocar
         FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
         WHERE s.token_hash = $1 AND u.activo`, [sha256(token), String(INACTIVIDAD_MIN)]);
      const r = rows[0];
      if (r && !r.revocada && r.vigente && r.activa) {
        const { revocada, motivo, vigente, activa, tocar, ...user } = r;
        req.user = user;
        if (tocar && req.headers["x-latido"] !== "1") await query("UPDATE sesiones SET ultima_actividad = now() WHERE id = $1", [r.sesionId]);
      } else if (r) {
        const motivo = r.revocada ? r.motivo : !r.vigente ? "vencida" : "inactividad";
        if (!r.revocada) await query("UPDATE sesiones SET revocada = true, motivo_cierre = $2 WHERE id = $1", [r.sesionId, motivo]);
        req.cierre = MENSAJES_CIERRE[motivo] ?? null;
        req.user = null;
      }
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

const sinSesion = (req) => new HttpError(401, req.cierre ?? "Inicia sesión para continuar");
export const requireAuth = (req, res, next) => (req.user ? next() : next(sinSesion(req)));

export const permitir = (modulo) => (req, res, next) => {
  if (!req.user) return next(sinSesion(req));
  if (req.user.debeCambiarPassword) return next(new HttpError(403, "Antes de continuar debes cambiar tu contraseña"));
  if (!PERMISOS[modulo]?.includes(req.user.rol)) return next(new HttpError(403, "No tienes permiso para esta acción"));
  next();
};

export async function auditar(req, accion, entidad, entidadId, detalle, client) {
  const q = client ?? { query };
  await q.query(
    "INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, detalle, ip) VALUES ($1,$2,$3,$4,$5,$6)",
    [req.user?.id ?? null, accion, entidad, entidadId == null ? null : String(entidadId), detalle ? JSON.stringify(detalle) : null, req.ip]);
}
