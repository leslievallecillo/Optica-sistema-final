import { env } from "../config/env.js";

// Envío de correo con SMTP (variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).
// Sin SMTP configurado (desarrollo) el mensaje se escribe en la consola del servidor.
export async function enviarCorreo({ para, asunto, texto }) {
  if (!process.env.SMTP_HOST) {
    console.log(`\n[correo no enviado: falta SMTP_HOST]\nPara: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return false;
  }
  const { default: nodemailer } = await import("nodemailer");
  const t = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT ?? 587), secure: process.env.SMTP_PORT === "465",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  await t.sendMail({ from: process.env.SMTP_FROM ?? process.env.SMTP_USER, to: para, subject: asunto, text: texto });
  return true;
}
export const urlPublica = (ruta) => `${env.clientOrigin}${ruta}`;
