// Uso: npm run admin:reset -- "NuevaClaveSegura123"  [correo]
import { pool } from "./pool.js";
import { hashPassword } from "../utils/password.js";
const [pass, email = "leslievallecillo52@gmail.com"] = process.argv.slice(2);
if (!pass || pass.length < 10) { console.error("Indica una contraseña de al menos 10 caracteres."); process.exit(1); }
const r = await pool.query(
  "UPDATE usuarios SET password_hash=$1, intentos_fallidos=0, bloqueado_hasta=NULL, debe_cambiar_password=false WHERE lower(email)=lower($2) RETURNING id",
  [hashPassword(pass), email]);
console.log(r.rowCount ? `Contraseña actualizada para ${email}` : `No existe el usuario ${email}`);
await pool.end();
