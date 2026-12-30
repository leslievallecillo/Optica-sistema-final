import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { verificarGoogle } from "../utils/google.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { hashPassword, verifyPassword, newToken, sha256 } from "../utils/password.js";
import { subidaImagen } from "../utils/upload.js";
import { enviarCorreo, urlPublica } from "../utils/mail.js";
import { SESSION_HOURS, PERMISOS, setSessionCookie, clearSessionCookie, requireAuth, auditar } from "../middleware/auth.js";
import { nombrePersona, correoValido, textoReq } from "../utils/validar.js";

export const auth = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: { message: "Demasiados intentos. Espera unos minutos." } } });

const modulosDe = (rol) => Object.entries(PERMISOS).filter(([, r]) => r.includes(rol)).map(([m]) => m);
const publico = (u) => ({ avatarUrl: u.avatarUrl ?? u.avatar_url ?? null, id: u.id, nombres: u.nombres, apellidos: u.apellidos, email: u.email, rol: u.rol,
  debeCambiarPassword: u.debeCambiarPassword ?? u.debe_cambiar_password, modulos: modulosDe(u.rol) });

auth.post("/login", loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = z.object({ email: z.string().trim().email().max(160), password: z.string().min(1).max(200) }).parse(req.body);
  const { rows } = await query("SELECT * FROM usuarios WHERE lower(email) = lower($1)", [email]);
  const u = rows[0];
  const generic = new HttpError(401, "Correo o contraseña incorrectos");
  if (!u || !u.activo) { verifyPassword(password, "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAA"); throw generic; }
  if (u.bloqueado_hasta && u.bloqueado_hasta > new Date()) throw new HttpError(429, "Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo más tarde.");
  if (u.bloqueado_hasta) { u.intentos_fallidos = 0; await query("UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = $1", [u.id]); }   // el bloqueo ya venció
  if (!verifyPassword(password, u.password_hash)) {
    const bloquear = u.intentos_fallidos + 1 >= 5;
    await query("UPDATE usuarios SET intentos_fallidos = intentos_fallidos + 1, bloqueado_hasta = CASE WHEN $2 THEN now() + interval '15 minutes' ELSE bloqueado_hasta END WHERE id = $1", [u.id, bloquear]);
    await auditar({ user: u, ip: req.ip }, "login_fallido", "usuarios", u.id);
    throw generic;
  }
  await abrirSesion(req, res, u);
}));

// Entrar con Google: solo para correos que ya son usuarios activos del sistema. No crea cuentas.
auth.get("/opciones", (req, res) => res.json({ data: { googleClientId: env.googleClientId || null } }));
auth.post("/google", loginLimiter, asyncHandler(async (req, res) => {
  if (!env.googleClientId) throw new HttpError(503, "El acceso con Google no está configurado");
  const { credential } = z.object({ credential: z.string().min(20).max(4096) }).parse(req.body);
  const g = await verificarGoogle(credential, env.googleClientId);
  if (!g) throw new HttpError(401, "No pudimos confirmar tu cuenta de Google. Inténtalo de nuevo.");
  const u = (await query("SELECT * FROM usuarios WHERE lower(email) = lower($1)", [g.email])).rows[0];
  if (!u || !u.activo) throw new HttpError(401, "Esa cuenta de Google no tiene acceso al sistema. Pide al administrador que registre tu correo.");
  if (u.bloqueado_hasta && u.bloqueado_hasta > new Date()) throw new HttpError(429, "Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo más tarde.");
  await abrirSesion(req, res, u);
}));

async function abrirSesion(req, res, u) {
  const token = newToken();
  await query("UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso = now() WHERE id = $1", [u.id]);
  // Una sola sesión por usuario: si había otra abierta (otro dispositivo o navegador), se cierra.
  await query("UPDATE sesiones SET revocada = true, motivo_cierre = 'otro_dispositivo' WHERE usuario_id = $1 AND NOT revocada", [u.id]);
  await query("INSERT INTO sesiones (usuario_id, token_hash, ip, user_agent, expira_en) VALUES ($1,$2,$3,$4, now() + ($5 || ' hours')::interval)",
    [u.id, sha256(token), req.ip, (req.headers["user-agent"] ?? "").slice(0, 250), String(SESSION_HOURS)]);
  await auditar({ user: u, ip: req.ip }, "login", "usuarios", u.id);
  setSessionCookie(res, token);
  res.json({ data: publico(u) });
}

auth.get("/me", requireAuth, (req, res) => res.json({ data: publico(req.user) }));

auth.post("/logout", asyncHandler(async (req, res) => {
  if (req.user) {
    await query("UPDATE sesiones SET revocada = true, motivo_cierre = 'salida' WHERE id = $1", [req.user.sesionId]);
    await auditar(req, "logout", "usuarios", req.user.id);
  }
  clearSessionCookie(res);
  res.json({ data: { ok: true } });
}));

const passwordSchema = z.string().min(10, "Mínimo 10 caracteres").max(100)
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "Debe incluir letras y números");

auth.post("/cambiar-password", requireAuth, asyncHandler(async (req, res) => {
  const { actual, nueva } = z.object({ actual: z.string().min(1), nueva: passwordSchema }).parse(req.body);
  const { rows } = await query("SELECT password_hash FROM usuarios WHERE id = $1", [req.user.id]);
  if (!verifyPassword(actual, rows[0].password_hash)) throw new HttpError(400, "La contraseña actual no es correcta");
  if (actual === nueva) throw new HttpError(400, "La contraseña nueva debe ser distinta de la actual");
  await query("UPDATE usuarios SET password_hash = $1, debe_cambiar_password = false WHERE id = $2", [hashPassword(nueva), req.user.id]);
  // Cierra las demás sesiones.
  await query("UPDATE sesiones SET revocada = true WHERE usuario_id = $1 AND id <> $2", [req.user.id, req.user.sesionId]);
  await auditar(req, "cambio_password", "usuarios", req.user.id);
  res.json({ data: { ok: true } });
}));

// ── Perfil propio ──
auth.get("/perfil", requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT id, nombres, apellidos, email, rol, avatar_url AS "avatarUrl", ultimo_acceso AS "ultimoAcceso" FROM usuarios WHERE id = $1`, [req.user.id]);
  res.json({ data: rows[0] });
}));
auth.put("/perfil", requireAuth, asyncHandler(async (req, res) => {
  const d = z.object({ nombres: nombrePersona({ min: 1, max: 60, etiqueta: "El nombre" }), apellidos: nombrePersona({ min: 1, max: 60, etiqueta: "El apellido" }), email: textoReq(correoValido, "Escribe el correo") }).parse(req.body);
  try { await query("UPDATE usuarios SET nombres=$1, apellidos=$2, email=$3 WHERE id=$4", [d.nombres, d.apellidos, d.email, req.user.id]); }
  catch (e) { if (e.code === "23505") throw new HttpError(409, "Ese correo ya está en uso"); throw e; }
  res.json({ data: { ok: true } });
}));
const avatar = subidaImagen("avatares");
auth.post("/perfil/avatar", requireAuth, avatar.single("imagen"), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Selecciona una imagen");
  const url = req.file.url;
  await query("UPDATE usuarios SET avatar_url = $1 WHERE id = $2", [url, req.user.id]);
  res.json({ data: { avatarUrl: url } });
}));

// ── Recuperar contraseña por correo (enlace de un solo uso, 15 minutos) ──
const recLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: { message: "Demasiados intentos. Espera unos minutos." } } });
auth.post("/recuperar", recLimiter, asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().email().max(160) }).parse(req.body);
  const { rows } = await query("SELECT id, nombres FROM usuarios WHERE lower(email) = lower($1) AND activo", [email]);
  if (rows[0]) {
    const token = newToken();
    await query("UPDATE password_resets SET usado = true WHERE usuario_id = $1 AND NOT usado", [rows[0].id]);
    await query("INSERT INTO password_resets (usuario_id, token_hash, expira_en) VALUES ($1,$2, now() + interval '15 minutes')", [rows[0].id, sha256(token)]);
    await enviarCorreo({ para: email, asunto: "Restablecer contraseña, Óptica 2020",
      texto: `Hola ${rows[0].nombres},\n\nPara crear una contraseña nueva abre este enlace (vale 15 minutos y se usa una sola vez):\n${urlPublica(`/admin/restablecer?token=${token}`)}\n\nSi no lo pediste tú, ignora este mensaje.` }).catch((e) => console.error("correo:", e.message));
  }
  // Misma respuesta exista o no la cuenta, para no revelar quién tiene acceso.
  res.json({ data: { ok: true } });
}));
auth.post("/restablecer", recLimiter, asyncHandler(async (req, res) => {
  const { token, nueva } = z.object({ token: z.string().min(20).max(200), nueva: passwordSchema }).parse(req.body);
  const { rows } = await query("UPDATE password_resets SET usado = true WHERE token_hash = $1 AND NOT usado AND expira_en > now() RETURNING usuario_id", [sha256(token)]);
  if (!rows[0]) throw new HttpError(400, "El enlace no es válido o ya venció. Pide uno nuevo.");
  await query("UPDATE usuarios SET password_hash = $1, debe_cambiar_password = false, intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = $2", [hashPassword(nueva), rows[0].usuario_id]);
  await query("UPDATE sesiones SET revocada = true WHERE usuario_id = $1", [rows[0].usuario_id]);
  await auditar({ user: { id: rows[0].usuario_id }, ip: req.ip }, "restablecer_password", "usuarios", rows[0].usuario_id);
  res.json({ data: { ok: true } });
}));
