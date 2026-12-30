import { z } from "zod";

// Ajustes de apariencia del sitio público ("Personalizar tienda"). Se guardan como JSON en configuracion.tienda.
const texto = (max) => z.string().trim().max(max, `Máximo ${max} caracteres`).default("");
const si = (v) => z.boolean().default(v);
const enlace = z.enum(["", "/catalogo", "/promociones", "/servicios", "/contacto"]).default("");
const imagen = z.string().max(400).refine((v) => v === "" || /^(\/uploads\/|\/img\/|\/demo\/|https:\/\/)[^\s"'()]+$/.test(v), "Imagen no válida").default("");
const grupo = (forma) => { const o = z.object(forma); return z.preprocess((v) => v ?? {}, o); };

export const tiendaSchema = z.object({
  color: z.string().regex(/^(#[0-9a-fA-F]{6})?$/, "El color debe ser como #1b150f").default(""),
  botones: z.enum(["pastilla", "redondeado", "recto"]).default("pastilla"),
  anuncio: grupo({ activo: si(false), texto: texto(120), enlace }),
  whatsapp: grupo({ flotante: si(true), mensaje: texto(160) }),
  portada: grupo({ modo: z.enum(["3d", "imagen"]).default("3d"), titulo: texto(70), texto: texto(160), boton: texto(30), imagen, oscuridad: z.coerce.number().int().min(0).max(80).default(45) }),
  banner: grupo({ activo: si(false), titulo: texto(70), texto: texto(160), boton: texto(30), enlace, imagen }),
  catalogo: grupo({ titulo: texto(50), texto: texto(160), columnas: z.coerce.number().int().min(2).max(4).default(3), proporcion: z.enum(["4/5", "1/1", "4/3"]).default("4/5"), categoria: si(true), precios: si(true), carrito: si(true), lentes: si(true) }),
  ficha: grupo({ relacionados: si(true), boton: texto(40) }),
  pie: grupo({ nota: texto(240) }),
  seo: grupo({ titulo: texto(70), descripcion: texto(160) }),
});

export function leerTienda(valor) {
  let crudo = {};
  try { crudo = JSON.parse(valor || "{}"); } catch { /* valor dañado: se usan los de fábrica */ }
  const r = tiendaSchema.safeParse(crudo);
  return r.success ? r.data : tiendaSchema.parse({});
}
