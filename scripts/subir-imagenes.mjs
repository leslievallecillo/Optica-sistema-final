// Sube a la nube (ImgBB) las imágenes que vienen con el sistema y cambia la base de datos a esos enlaces.
// Se puede repetir: lo ya subido no se vuelve a subir. Uso: npm run imagenes:subir
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basename, extname, join, relative } from "node:path";
import { subirAImgbb } from "../server/src/utils/upload.js";
import { pool, query } from "../server/src/db/pool.js";

const PUBLICO = fileURLToPath(new URL("../client/public", import.meta.url));
const MAPA = fileURLToPath(new URL("../client/src/lib/imagenes-nube.json", import.meta.url));
if (!process.env.IMGBB_API_KEY) { console.error("Primero activa la clave: npm run imagenes"); process.exit(1); }

const mapa = existsSync(MAPA) ? JSON.parse(readFileSync(MAPA, "utf8")) : {};
const archivos = readdirSync(join(PUBLICO, "img"), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.(jpe?g|png|webp)$/i.test(f.name))
  .map((f) => join(f.parentPath, f.name));
let nuevas = 0, fallos = 0;
for (const archivo of archivos) {
  const ruta = `/${relative(PUBLICO, archivo).replaceAll("\\", "/")}`;
  if (mapa[ruta]) continue;
  try {
    mapa[ruta] = await subirAImgbb(readFileSync(archivo), basename(archivo, extname(archivo)));
    nuevas += 1;
    writeFileSync(MAPA, `${JSON.stringify(mapa, null, 1)}\n`);
    console.log(`${nuevas}. ${ruta}`);
  } catch (e) {
    console.error(`No subió ${ruta}: ${e.message}`);
    if (++fallos >= 3) break;   // si el servicio está rechazando, no insistir
  }
}

let filas = 0;
for (const [ruta, url] of Object.entries(mapa)) {
  for (const [tabla, col] of [["productos", "imagen_url"], ["catalogo_web", "imagen_url"], ["usuarios", "avatar_url"]])
    filas += (await query(`UPDATE ${tabla} SET ${col} = $1 WHERE ${col} = $2`, [url, ruta])).rowCount;
}
console.log(`\nSubidas ahora: ${nuevas}. En la nube: ${Object.keys(mapa).length} de ${archivos.length}. Registros actualizados: ${filas}.`);
await pool.end();
process.exitCode = fallos ? 1 : 0;
