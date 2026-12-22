import { z } from "zod";

export const paginacion = (q, max = 100) => {
  const p = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(max).default(20) }).parse(q);
  return { ...p, offset: (p.page - 1) * p.limit };
};
export const metaPaginas = (total, p) => ({ total, page: p.page, limit: p.limit, pages: Math.max(1, Math.ceil(total / p.limit)) });

// Texto opcional: "" se guarda como NULL.
export const textoOpc = (max = 200) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
export const fechaISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida (AAAA-MM-DD)")
  .refine((s) => { const d = new Date(`${s}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s) && s >= "1900-01-01" && s <= "2100-12-31"; }, "Esa fecha no existe");
export const id = z.coerce.number().int().positive();
