import multer from "multer";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HttpError } from "./httpError.js";
import "./certificados.js";

export const UPLOADS = resolve(fileURLToPath(new URL("../../uploads", import.meta.url)));
const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

// Tipo real según los primeros bytes (el tipo que declara el navegador no es de fiar).
function tipoReal(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

// Hosting gratuito de imágenes (ImgBB o Cloudinary). Sin configurarlo, en este equipo se guardan en server/uploads.
export const hostingImagenes = () => (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET ? "cloudinary" : process.env.IMGBB_API_KEY ? "imgbb" : "local");

export async function subirACloudinary(buffer, mime, carpeta) {
  const { CLOUDINARY_CLOUD_NAME: nube, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  const folder = `optica2020/${carpeta}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${secret}`).digest("hex");
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mime }), "imagen");
  form.append("api_key", key); form.append("timestamp", String(timestamp)); form.append("folder", folder); form.append("signature", signature);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${nube}/image/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.secure_url) throw new HttpError(502, `No se pudo subir la imagen al hosting${j?.error?.message ? `: ${j.error.message}` : ""}`);
  // f_auto y q_auto: la imagen se sirve ya comprimida y en el formato más liviano para cada navegador.
  return j.secure_url.replace("/upload/", "/upload/f_auto,q_auto,w_1400,c_limit/");
}

// ImgBB: API oficial y gratuita. La clave viaja en el cuerpo para que no quede en registros de direcciones.
export async function subirAImgbb(buffer, nombre) {
  const form = new FormData();
  form.append("key", process.env.IMGBB_API_KEY);
  form.append("image", buffer.toString("base64"));
  if (nombre) form.append("name", nombre);
  const r = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body: form, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.data?.url) throw new HttpError(502, `No se pudo subir la imagen al hosting${j?.error?.message ? `: ${j.error.message}` : ""}`);
  return j.data.url;
}

// Subida de imágenes: solo JPG, PNG o WebP, hasta 3 MB (el navegador ya las reduce antes de enviarlas).
// Deja la dirección final en req.file.url.
export function subidaImagen(carpeta) {
  const mem = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 3 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(new HttpError(400, "Solo se permiten imágenes JPG, PNG o WebP"))),
  });
  const guardar = async (req, res, next) => {
    try {
      // Enlace de una imagen ya alojada (por ejemplo en image2url.com): se guarda tal cual.
      if (!req.file && typeof req.body?.enlace === "string" && req.body.enlace.trim()) {
        let u; try { u = new URL(req.body.enlace.trim()); } catch { throw new HttpError(400, "El enlace no es válido"); }
        if (u.protocol !== "https:" || u.username || u.password || u.href.length > 500) throw new HttpError(400, "Usa un enlace https de la imagen");
        req.file = { url: u.href };
        return next();
      }
      if (!req.file) return next();
      const mime = tipoReal(req.file.buffer);
      if (!mime) throw new HttpError(400, "El archivo no es una imagen válida");
      if (hostingImagenes() === "cloudinary") req.file.url = await subirACloudinary(req.file.buffer, mime, carpeta);
      else if (hostingImagenes() === "imgbb") req.file.url = await subirAImgbb(req.file.buffer);
      // Sin hosting configurado se guardan en server/uploads. En producción no, porque el disco se borra en cada despliegue.
      else if (process.env.NODE_ENV === "production" && process.env.IMAGENES_LOCAL !== "1") throw new HttpError(503, "Falta activar el alojamiento de imágenes (npm run imagenes). Mientras tanto, pega el enlace de una imagen ya subida.");
      else {
        const dir = resolve(UPLOADS, carpeta);
        mkdirSync(dir, { recursive: true });
        const nombre = randomBytes(12).toString("hex") + EXT[mime];
        writeFileSync(resolve(dir, nombre), req.file.buffer);
        req.file.url = `/uploads/${carpeta}/${nombre}`;
      }
      req.file.buffer = undefined;
      next();
    } catch (e) { next(e); }
  };
  return { single: (campo) => [mem.single(campo), guardar] };
}
