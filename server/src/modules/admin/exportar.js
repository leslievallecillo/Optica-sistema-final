import { Router } from "express";
import { z } from "zod";
import ExcelJS from "exceljs";
import { asyncHandler } from "../../utils/httpError.js";
import { hoy } from "../../utils/fechas.js";
import { permitir } from "../../middleware/auth.js";

export const exportar = Router();
exportar.use(permitir("inicio"));

// ── Exportar a Excel: tabla con formato, filtros y totales ──
const celda = z.union([z.string().max(500), z.number(), z.null()]);
const excelSchema = z.object({
  empresa: z.string().max(120).default("Óptica 2020"),
  ruc: z.string().max(20).optional(),
  logo: z.string().max(400_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).optional(),
  titulo: z.string().min(1).max(120),
  filtros: z.array(z.string().max(200)).max(10).default([]),
  totales: z.array(z.tuple([z.string().max(60), celda, z.enum(["texto", "moneda", "entero"]).default("texto")])).max(10).default([]),
  columnas: z.array(z.object({ h: z.string().min(1).max(40), tipo: z.enum(["texto", "moneda", "entero", "fecha"]).default("texto") })).min(1).max(12),
  filas: z.array(z.array(celda).max(12)).max(5000),
});
const FMT = { moneda: '"C$" #,##0.00', entero: "#,##0", fecha: "dd/mm/yyyy", texto: "@" };
const AZUL = "FF1F3A68", AZUL_CLARO = "FFEAF0FA", GRIS = "FF5B6472";

exportar.post("/excel", asyncHandler(async (req, res) => {
  const d = excelSchema.parse(req.body);
  const wb = new ExcelJS.Workbook();
  wb.creator = d.empresa; wb.created = new Date();
  const ws = wb.addWorksheet(d.titulo.slice(0, 30), { views: [{ showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  const n = d.columnas.length;
  const ancho = d.columnas.map((c, i) => Math.min(48, Math.max(c.h.length + 4, ...d.filas.slice(0, 300).map((f) => String(f[i] ?? "").length + (c.tipo === "moneda" ? 6 : 2)), c.tipo === "fecha" ? 13 : 8)));
  ancho.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  let fila = 1;
  if (d.logo) {   // el logo de la empresa, arriba de todo
    ws.getRow(fila).height = 54;
    ws.addImage(wb.addImage({ base64: d.logo, extension: "png" }), { tl: { col: 0.1, row: 0.1 }, ext: { width: 64, height: 64 }, editAs: "oneCell" });
    fila += 1;
  }
  const unir = (r) => { if (n > 1) ws.mergeCells(r, 1, r, n); };
  ws.getCell(fila, 1).value = d.ruc ? `${d.empresa}  ·  RUC: ${d.ruc}` : d.empresa; ws.getCell(fila, 1).font = { name: "Calibri", size: 11, bold: true, color: { argb: GRIS } }; unir(fila); fila += 1;
  ws.getCell(fila, 1).value = d.titulo; ws.getCell(fila, 1).font = { name: "Calibri", size: 20, bold: true, color: { argb: AZUL } }; ws.getRow(fila).height = 30; unir(fila); fila += 1;
  const sub = [...d.filtros, `Emitido el ${new Date().toLocaleDateString("es-NI", { day: "2-digit", month: "long", year: "numeric" })}`].join("   |   ");
  ws.getCell(fila, 1).value = sub; ws.getCell(fila, 1).font = { name: "Calibri", size: 10, color: { argb: GRIS } }; unir(fila); fila += 2;

  if (d.totales.length) {   // tarjetas de totales: etiqueta arriba, cifra abajo
    d.totales.forEach(([et, val, tipo], i) => {
      const c = i + 1; if (c > n) return;
      const a = ws.getCell(fila, c), b = ws.getCell(fila + 1, c);
      a.value = et; a.font = { name: "Calibri", size: 9, color: { argb: GRIS } }; a.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_CLARO } };
      b.value = val; b.numFmt = FMT[tipo]; b.font = { name: "Calibri", size: 14, bold: true, color: { argb: AZUL } }; b.fill = a.fill; b.alignment = { horizontal: "left", vertical: "middle" };
      a.alignment = { horizontal: "left", indent: 1 }; b.alignment = { horizontal: "left", indent: 1, vertical: "middle" };
    });
    ws.getRow(fila + 1).height = 24; fila += 3;
  }

  const filas = d.filas.map((f) => d.columnas.map((c, i) => {
    const v = f[i] ?? null;
    if (c.tipo === "fecha" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(`${v.slice(0, 10)}T12:00:00Z`);
    return v;
  }));
  ws.addTable({
    name: "Reporte", ref: `A${fila}`, headerRow: true, totalsRow: false, style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: d.columnas.map((c) => ({ name: c.h, filterButton: true })),
    rows: filas.length ? filas : [d.columnas.map(() => "")],
  });
  const cab = ws.getRow(fila); cab.height = 24;
  cab.eachCell((c) => { c.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }; c.alignment = { vertical: "middle", horizontal: "left", indent: 1 }; });
  d.columnas.forEach((c, i) => {
    if (c.tipo === "moneda" || c.tipo === "entero") cab.getCell(i + 1).alignment = { vertical: "middle", horizontal: "right", indent: 1 };
    for (let r = fila + 1; r <= fila + Math.max(filas.length, 1); r += 1) {
      const x = ws.getCell(r, i + 1);
      x.numFmt = FMT[c.tipo]; x.font = { name: "Calibri", size: 11, color: { argb: "FF1D2433" } };
      x.alignment = { vertical: "middle", horizontal: c.tipo === "texto" || c.tipo === "fecha" ? "left" : "right", indent: 1 };
      x.border = { bottom: { style: "thin", color: { argb: "FFD9DEE7" } } };
    }
  });
  ws.views = [{ showGridLines: false, state: "frozen", ySplit: fila }];
  ws.pageSetup.printTitlesRow = `${fila}:${fila}`;
  ws.headerFooter = { oddFooter: "&L&8" + d.empresa + "&R&8Página &P de &N" };

  const nombre = `${d.titulo}`.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase();
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${nombre || "reporte"}-${hoy()}.xlsx"`);
  await wb.xlsx.write(res); res.end();
}));
