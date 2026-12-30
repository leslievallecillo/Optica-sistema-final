// Activa el envío de correos: pide la contraseña de aplicación de Gmail (no se muestra al escribirla),
// manda un correo de prueba y solo si sale bien la guarda en .env.
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";
import "../server/src/utils/certificados.js";

const ENV = fileURLToPath(new URL("../.env", import.meta.url));
const env = readFileSync(ENV, "utf8");
const leer = (k) => env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1].trim().replace(/^"|"$/g, "");
const usuario = leer("SMTP_USER");
if (!usuario) { console.error("Falta SMTP_USER en el archivo .env"); process.exit(1); }

console.log(`\nCorreo del sistema: ${usuario}`);
console.log("Necesitas una contraseña de aplicación (16 letras). No sirve la contraseña normal de Gmail.");
console.log("Créala aquí, con esa cuenta: https://myaccount.google.com/apppasswords\n");

let oculto = false;
const salida = new Writable({ write(t, c, ok) { if (!oculto) process.stdout.write(t, c); ok(); } });
const rl = createInterface({ input: process.stdin, output: salida, terminal: true });
const clave = await new Promise((ok) => { rl.question("Pégala y pulsa Enter (no se verá): ", ok); oculto = true; });
rl.close();
const pass = clave.replace(/\s/g, "");
console.log("");
if (!/^[a-zA-Z]{16}$/.test(pass)) { console.error("Eso no es una contraseña de aplicación: son 16 letras. No se guardó nada."); process.exit(1); }

const puerto = Number(leer("SMTP_PORT") ?? 587);
try {
  await nodemailer.createTransport({ host: leer("SMTP_HOST") ?? "smtp.gmail.com", port: puerto, secure: puerto === 465, auth: { user: usuario, pass } })
    .sendMail({ from: leer("SMTP_FROM") ?? usuario, to: usuario, subject: "Correo del sistema activado", text: "El sistema de la óptica ya puede enviar correos." });
} catch (e) {
  console.error(`Gmail no aceptó el envío: ${e.message}\nNo se guardó nada.`);
  process.exit(1);
}
writeFileSync(ENV, env.replace(/^SMTP_PASS=.*?(\r?)$/m, (_, r) => `SMTP_PASS=${pass}${r}`));
console.log(`Listo. Revisa la bandeja de ${usuario}: debe haber llegado un correo de prueba.\nReinicia el sistema (npm run dev) para que lo use.`);
