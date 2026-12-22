// Reduce la imagen en el navegador antes de subirla: máximo 1400 px y WebP. Ahorra datos, espacio y tiempo de carga.
export async function reducirImagen(file, { max = 1400, calidad = 0.82 } = {}) {
  if (!file.type.startsWith("image/")) throw new Error("Elige un archivo de imagen");
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * escala); const h = Math.round(bmp.height * escala);
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((ok) => canvas.toBlob(ok, "image/webp", calidad));
  if (!blob || blob.size >= file.size) return file.size <= 3 * 1024 * 1024 ? file : (blob ?? file);
  return new File([blob], "imagen.webp", { type: "image/webp" });
}
