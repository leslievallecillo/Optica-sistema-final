// Activa el alojamiento de imágenes en la nube (ImgBB, gratis): pide la clave de la API,
// sube una imagen de prueba y solo si sale bien la guarda en .env.
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { subirAImgbb } from "../server/src/utils/upload.js";

const ENV = fileURLToPath(new URL("../.env", import.meta.url));
console.log("\nCrea una cuenta gratis en https://imgbb.com y copia tu clave en https://api.imgbb.com\n");

let oculto = false;
const salida = new Writable({ write(t, c, ok) { if (!oculto) process.stdout.write(t, c); ok(); } });
const rl = createInterface({ input: process.stdin, output: salida, terminal: true });
const clave = (await new Promise((ok) => { rl.question("Pega la clave de la API y pulsa Enter (no se verá): ", ok); oculto = true; })).trim();
rl.close();
console.log("");

if (!/^[a-f0-9]{32}$/i.test(clave)) {
  console.error("Esa no parece una clave de ImgBB (son 32 letras y números). No se guardó nada.");
  process.exitCode = 1;
} else {
  process.env.IMGBB_API_KEY = clave;
  try {
    const logo = readFileSync(new URL("../client/public/img/logo-2020-sm.png", import.meta.url));
    console.log(`Imagen de prueba subida: ${await subirAImgbb(logo)}`);
    let env = readFileSync(ENV, "utf8");
    const linea = /^IMGBB_API_KEY=.*?(\r?)$/m;
    env = linea.test(env) ? env.replace(linea, (_, r) => `IMGBB_API_KEY=${clave}${r}`) : `${env.trimEnd()}\nIMGBB_API_KEY=${clave}\n`;
    writeFileSync(ENV, env);
    console.log("Listo. Reinicia el sistema (npm run dev): las imágenes nuevas se guardarán en la nube.");
  } catch (e) {
    console.error(`ImgBB no aceptó la subida: ${e.message}\nNo se guardó nada.`);
    process.exitCode = 1;   // sin cortar en seco: Windows falla si se cierra a media conexión
  }
}
