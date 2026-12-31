import { Router } from "express";
import { z } from "zod";
import { query, tx } from "../../db/pool.js";
import { asyncHandler, HttpError } from "../../utils/httpError.js";
import { id } from "../../utils/http.js";
import { nombreEmpresa, rucNI, telefonoNI, correoValido, direccion, textoCorto, textoLibre, textoLibreReq, comoTexto } from "../../utils/validar.js";
import { permitir } from "../../middleware/auth.js";
import { subidaImagen, hostingImagenes } from "../../utils/upload.js";
import { tiendaSchema, leerTienda } from "../../utils/tienda.js";

// Configuración del negocio: datos de la empresa, catálogos simples y catálogo web.
export const config = Router();
config.use(permitir("configuracion"));

// ── Datos de la empresa (alimentan el sitio público) ──
const EMPRESA = { nombre: "negocio_nombre", lema: "negocio_lema", ruc: "ruc", telefono: "telefono", whatsapp: "whatsapp", correo: "correo", direccion: "direccion", horario: "horario", logoUrl: "logo_url", facebook: "red_facebook", instagram: "red_instagram", tiktok: "red_tiktok", mapaEmbed: "mapa_embed", imagenPortada: "imagen_portada", imagenNosotros: "imagen_nosotros" };
const IMAGENES = { portada: "imagen_portada", nosotros: "imagen_nosotros" };
config.get("/empresa", asyncHandler(async (req, res) => {
  const { rows } = await query("SELECT clave, valor FROM configuracion WHERE clave = ANY($1)", [Object.values(EMPRESA)]);
  const m = Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
  res.json({ data: { ...Object.fromEntries(Object.entries(EMPRESA).map(([k, c]) => [k, m[c] ?? ""])), hosting: hostingImagenes() } });
}));
// Enlace de red social: solo https y solo el dominio de esa red (evita enlaces a otros sitios).
const redSocial = (patron, nombre, ejemplo) => z.string().trim().max(300).refine((v) => v === "" || patron.test(v), `${nombre}: escribe el enlace completo, por ejemplo ${ejemplo}`).optional().default("");
const empresaSchema = z.object({
  nombre: nombreEmpresa, lema: comoTexto(textoLibre(160, "El lema")), ruc: comoTexto(rucNI),
  telefono: comoTexto(telefonoNI), whatsapp: comoTexto(telefonoNI),
  correo: comoTexto(correoValido), direccion: comoTexto(direccion), horario: comoTexto(textoLibre(240, "El horario")),
  facebook: comoTexto(redSocial(/^https:\/\/(www\.|m\.|web\.)?(facebook|fb)\.com\/[\w.\-/?=&%]+$/i, "Facebook", "https://www.facebook.com/tu-pagina")),
  instagram: comoTexto(redSocial(/^https:\/\/(www\.)?instagram\.com\/[\w.\-/?=&%]+$/i, "Instagram", "https://www.instagram.com/tu_usuario")),
  tiktok: comoTexto(redSocial(/^https:\/\/(www\.)?tiktok\.com\/@?[\w.\-/?=&%]+$/i, "TikTok", "https://www.tiktok.com/@tu_usuario")),
  mapaEmbed: comoTexto(redSocial(/^https:\/\/www\.google\.com\/maps\/embed\?pb=[\w\-!%.=,+:;~*]+$/i, "El mapa", "el enlace del iframe de Google Maps (Compartir > Insertar un mapa)")),
});
config.put("/empresa", asyncHandler(async (req, res) => {
  const d = empresaSchema.parse(req.body);
  await tx(async (c) => {
    for (const [k, v] of Object.entries(d))
      await c.query(`INSERT INTO configuracion (clave, valor) VALUES ($1,$2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [EMPRESA[k], v]);
  });
  res.json({ data: { ok: true } });
}));
const logo = subidaImagen("empresa");
config.post("/empresa/logo", logo.single("imagen"), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Selecciona una imagen");
  const url = req.file.url;
  await query(`INSERT INTO configuracion (clave, valor) VALUES ('logo_url',$1) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [url]);
  res.json({ data: { logoUrl: url } });
}));

config.post("/empresa/imagen/:cual", logo.single("imagen"), asyncHandler(async (req, res) => {
  const clave = IMAGENES[req.params.cual];
  if (!clave) throw new HttpError(404, "Imagen desconocida");
  if (!req.file) throw new HttpError(400, "Selecciona una imagen");
  await query(`INSERT INTO configuracion (clave, valor) VALUES ($1,$2) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [clave, req.file.url]);
  res.json({ data: { url: req.file.url } });
}));
config.delete("/empresa/imagen/:cual", asyncHandler(async (req, res) => {
  const clave = IMAGENES[req.params.cual];
  if (!clave) throw new HttpError(404, "Imagen desconocida");
  await query("DELETE FROM configuracion WHERE clave = $1", [clave]);
  res.json({ data: { ok: true } });
}));

config.delete("/empresa/logo", asyncHandler(async (req, res) => {
  await query("DELETE FROM configuracion WHERE clave = 'logo_url'");
  res.json({ data: { ok: true } });
}));

// ── Catálogos simples: categorías, tipos de pago, tipos de documento (se activan y desactivan, no se borran) ──
function catalogoSimple(ruta, tabla, entidad, extraCols = "") {
  const nombreSchema = z.object({ nombre: textoLibreReq(80, "El nombre") });
  config.get(`/${ruta}`, asyncHandler(async (req, res) => {
    const { rows } = await query(`SELECT id, nombre, activo ${extraCols} FROM ${tabla} ORDER BY activo DESC, nombre`);
    res.json({ data: rows });
  }));
  config.post(`/${ruta}`, asyncHandler(async (req, res) => {
    const { nombre } = nombreSchema.parse(req.body);
    try {
      const slug = tabla === "categorias_producto" ? nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : null;
      const r = tabla === "categorias_producto"
        ? await query("INSERT INTO categorias_producto (slug, nombre, orden) VALUES ($1,$2,(SELECT COALESCE(max(orden),0)+1 FROM categorias_producto)) RETURNING id", [slug, nombre])
        : await query(`INSERT INTO ${tabla} (nombre) VALUES ($1) RETURNING id`, [nombre]);
      res.status(201).json({ data: { id: r.rows[0].id } });
    } catch (e) { if (e.code === "23505") throw new HttpError(409, "Ya existe uno con ese nombre"); throw e; }
  }));
  config.put(`/${ruta}/:id`, asyncHandler(async (req, res) => {
    const d = nombreSchema.extend({ activo: z.boolean().default(true) }).parse(req.body);
    try {
      const r = await query(`UPDATE ${tabla} SET nombre = $1, activo = $2 WHERE id = $3`, [d.nombre, d.activo, id.parse(req.params.id)]);
      if (!r.rowCount) throw new HttpError(404, "No encontrado");
    } catch (e) { if (e.code === "23505") throw new HttpError(409, "Ya existe uno con ese nombre"); throw e; }
    res.json({ data: { ok: true } });
  }));
}
catalogoSimple("categorias", "categorias_producto", "categorias", `, slug, (SELECT count(*)::int FROM productos p WHERE p.categoria_id = categorias_producto.id) AS productos`);
catalogoSimple("tipos-pago", "tipos_pago", "tipos_pago");
catalogoSimple("tipos-documento", "tipos_documento", "tipos_documento");

// ── Personalizar tienda: apariencia del sitio público ──
config.get("/tienda", asyncHandler(async (req, res) => {
  const { rows } = await query("SELECT valor FROM configuracion WHERE clave = 'tienda'");
  res.json({ data: leerTienda(rows[0]?.valor) });
}));
config.put("/tienda", asyncHandler(async (req, res) => {
  const d = tiendaSchema.parse(req.body);
  await query(`INSERT INTO configuracion (clave, valor, descripcion) VALUES ('tienda',$1,'Apariencia del sitio público') ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`, [JSON.stringify(d)]);
  res.json({ data: d });
}));
const imgTienda = subidaImagen("tienda");
config.post("/tienda/imagen", imgTienda.single("imagen"), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Selecciona una imagen");
  res.json({ data: { imagenUrl: req.file.url } });
}));

// ── Catálogo web ──
const itemSchema = z.object({
  seccion: z.enum(["destacados", "promociones", "otros"]), titulo: textoLibreReq(100, "El título"),
  descripcion: comoTexto(textoLibre(400, "La descripción")), precio: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).nullable()),
  etiqueta: textoCorto(40, "La etiqueta"), orden: z.coerce.number().int().min(0).max(999).default(0), activo: z.boolean().default(true),
});
const COLS = `id, seccion, titulo, descripcion, precio::float AS precio, etiqueta, imagen_url AS "imagenUrl", orden, activo`;
config.get("/catalogo-web", asyncHandler(async (req, res) => {
  const { rows } = await query(`SELECT ${COLS} FROM catalogo_web ORDER BY seccion, orden, id DESC`);
  res.json({ data: rows });
}));
config.post("/catalogo-web", asyncHandler(async (req, res) => {
  const d = itemSchema.parse(req.body);
  const r = await query("INSERT INTO catalogo_web (seccion,titulo,descripcion,precio,etiqueta,orden,activo) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id", [d.seccion, d.titulo, d.descripcion, d.precio, d.etiqueta, d.orden, d.activo]);
  res.status(201).json({ data: { id: r.rows[0].id } });
}));
config.put("/catalogo-web/:id", asyncHandler(async (req, res) => {
  const d = itemSchema.parse(req.body);
  const r = await query("UPDATE catalogo_web SET seccion=$1,titulo=$2,descripcion=$3,precio=$4,etiqueta=$5,orden=$6,activo=$7 WHERE id=$8", [d.seccion, d.titulo, d.descripcion, d.precio, d.etiqueta, d.orden, d.activo, id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "No encontrado");
  res.json({ data: { ok: true } });
}));
config.delete("/catalogo-web/:id", asyncHandler(async (req, res) => {
  await query("DELETE FROM catalogo_web WHERE id = $1", [id.parse(req.params.id)]);
  res.json({ data: { ok: true } });
}));
const imgWeb = subidaImagen("catalogo");
config.post("/catalogo-web/:id/imagen", imgWeb.single("imagen"), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Selecciona una imagen");
  const url = req.file.url;
  const r = await query("UPDATE catalogo_web SET imagen_url = $1 WHERE id = $2", [url, id.parse(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, "No encontrado");
  res.json({ data: { imagenUrl: url } });
}));
