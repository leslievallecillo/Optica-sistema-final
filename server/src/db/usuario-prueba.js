// Solo en desarrollo: deja listo un usuario de prueba para revisar el sistema sin tocar la cuenta del administrador.
// Correo: prueba@optica2020.demo · Contraseña: la misma de los datos de demostración (ver README).
import { pool } from "./pool.js";
import { hashPassword } from "../utils/password.js";
import { DEMO_PASSWORD } from "./demo.js";

export const CORREO_PRUEBA = "prueba@optica2020.demo";

export async function asegurarUsuarioPrueba() {
  if (process.env.NODE_ENV === "production") return;
  try {
    const hash = hashPassword(DEMO_PASSWORD);
    const { rowCount } = await pool.query(
      "UPDATE usuarios SET password_hash = $2, activo = true, intentos_fallidos = 0, bloqueado_hasta = NULL, debe_cambiar_password = false WHERE lower(email) = lower($1)",
      [CORREO_PRUEBA, hash]);
    if (!rowCount) {
      await pool.query("INSERT INTO usuarios (nombres, apellidos, email, password_hash, rol, activo) VALUES ('Usuario', 'de Prueba', $1, $2, 'administrador', true)",
        [CORREO_PRUEBA, hash]);
    }
    console.log(`Usuario de prueba listo: ${CORREO_PRUEBA}`);
  } catch (e) {
    console.warn("No se pudo preparar el usuario de prueba:", e.message);
  }
}
