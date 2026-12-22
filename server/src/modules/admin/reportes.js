import { Router } from "express";
import { z } from "zod";
import { query } from "../../db/pool.js";
import { asyncHandler } from "../../utils/httpError.js";
import { fechaISO, id } from "../../utils/http.js";
import { permitir } from "../../middleware/auth.js";
import { hoy } from "../../utils/fechas.js";
import ExcelJS from "exceljs";

// Reportes de gestión (administrador y gerente). Todos aceptan rango de fechas y devuelven filas + totales.
export const reportes = Router();
reportes.use(permitir("reportes"));

const rango = z.object({ desde: fechaISO.optional(), hasta: fechaISO.optional() });
function fechas(q) {
  const r = rango.parse(q);
  const hasta = r.hasta ?? hoy();
  const d = new Date(`${hasta}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 30);
  return { desde: r.desde ?? d.toISOString().slice(0, 10), hasta };
}

reportes.get("/ventas", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const estado = z.enum(["abierta", "pagada", "anulada"]).optional().parse(req.query.estado);
  const { rows } = await query(
    `SELECT v.id, v.numero, v.fecha, COALESCE(c.nombre_completo, c.razon_social) AS cliente, td.nombre AS documento, u.nombres || ' ' || u.apellidos AS vendedor,
            v.total::float, v.pagado::float, (v.total - v.pagado)::float AS saldo, v.estado
     FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN tipos_documento td ON td.id = v.tipo_documento_id LEFT JOIN usuarios u ON u.id = v.usuario_id
     WHERE v.fecha BETWEEN $1 AND $2 AND ($3::text IS NULL OR v.estado = $3) ORDER BY v.fecha DESC, v.id DESC LIMIT 2000`, [f.desde, f.hasta, estado ?? null]);
  const vivas = rows.filter((r) => r.estado !== "anulada");
  const sum = (k) => Math.round(vivas.reduce((s, r) => s + r[k], 0) * 100) / 100;
  res.json({ data: rows, meta: { ...f, totales: { cantidad: vivas.length, total: sum("total"), pagado: sum("pagado"), saldo: sum("saldo") } } });
}));

reportes.get("/compras", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const { rows } = await query(
    `SELECT c.id, c.numero, c.fecha, p.nombre AS proveedor, c.total::float, c.estado, (SELECT COALESCE(sum(cantidad),0)::int FROM compra_detalles d WHERE d.compra_id = c.id) AS unidades
     FROM compras c LEFT JOIN proveedores p ON p.id = c.proveedor_id WHERE c.fecha BETWEEN $1 AND $2 ORDER BY c.fecha DESC, c.id DESC LIMIT 2000`, [f.desde, f.hasta]);
  const vivas = rows.filter((r) => r.estado === "registrada");
  res.json({ data: rows, meta: { ...f, totales: { cantidad: vivas.length, unidades: vivas.reduce((s, r) => s + r.unidades, 0), total: Math.round(vivas.reduce((s, r) => s + r.total, 0) * 100) / 100 } } });
}));

reportes.get("/inventario", asyncHandler(async (req, res) => {
  const cat = z.string().max(60).optional().parse(req.query.categoria) || null;
  const bajo = req.query.bajoStock === "1";
  const { rows } = await query(
    `SELECT p.id, p.codigo, p.modelo, c.nombre AS categoria, p.color, p.stock, p.stock_minimo AS "stockMinimo", p.costo::float, p.precio_venta::float AS "precioVenta",
            (p.stock * p.costo)::float AS "valorCosto"
     FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id
     WHERE p.activo AND ($1::text IS NULL OR c.slug = $1) AND (NOT $2 OR (p.stock_minimo > 0 AND p.stock <= p.stock_minimo)) ORDER BY c.orden, p.modelo`, [cat, bajo]);
  res.json({ data: rows, meta: { totales: { productos: rows.length, unidades: rows.reduce((s, r) => s + r.stock, 0), valorCosto: Math.round(rows.reduce((s, r) => s + r.valorCosto, 0) * 100) / 100 } } });
}));

// Utilidades = ventas cobradas (sin anuladas) menos el costo de los productos vendidos (costo guardado al momento de la venta).
reportes.get("/utilidades", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const { rows } = await query(
    `SELECT v.id, v.numero, v.fecha, COALESCE(c.nombre_completo, c.razon_social) AS cliente, v.total::float AS ingreso,
            COALESCE(sum(i.cantidad * i.costo_unitario) FILTER (WHERE i.tipo = 'producto'), 0)::float AS costo
     FROM ventas v JOIN clientes c ON c.id = v.cliente_id LEFT JOIN venta_items i ON i.venta_id = v.id
     WHERE v.estado <> 'anulada' AND v.fecha BETWEEN $1 AND $2 GROUP BY v.id, c.nombre_completo, c.razon_social ORDER BY v.fecha DESC, v.id DESC LIMIT 2000`, [f.desde, f.hasta]);
  const data = rows.map((r) => ({ ...r, utilidad: Math.round((r.ingreso - r.costo) * 100) / 100 }));
  const s = (k) => Math.round(data.reduce((a, r) => a + r[k], 0) * 100) / 100;
  res.json({ data, meta: { ...f, totales: { ingreso: s("ingreso"), costo: s("costo"), utilidad: s("utilidad") } } });
}));

// Kardex general: movimientos de todos los productos o de uno.
reportes.get("/kardex", asyncHandler(async (req, res) => {
  const f = fechas(req.query);
  const pid = req.query.productoId ? id.parse(req.query.productoId) : null;
  const { rows } = await query(
    `SELECT m.id, m.creado_en AS "creadoEn", p.codigo, p.modelo, m.tipo, m.cantidad, m.nota, u.nombres || ' ' || u.apellidos AS usuario
     FROM movimientos_inventario m JOIN productos p ON p.id = m.producto_id LEFT JOIN usuarios u ON u.id = m.usuario_id
     WHERE m.creado_en::date BETWEEN $1 AND $2 AND ($3::int IS NULL OR m.producto_id = $3) ORDER BY m.id DESC LIMIT 1000`, [f.desde, f.hasta, pid]);
  res.json({ data: rows, meta: f });
}));

// ── Exportar a Excel: tabla con formato, filtros y totales ──
const celda = z.union([z.string().max(500), z.number(), z.null()]);
const excelSchema = z.object({
  empresa: z.string().max(120).default("Óptica 2020"),
  titulo: z.string().min(1).max(120),
  filtros: z.array(z.string().max(200)).max(10).default([]),
  totales: z.array(z.tuple([z.string().max(60), celda, z.enum(["texto", "moneda", "entero"]).default("texto")])).max(10).default([]),
  columnas: z.array(z.object({ h: z.string().min(1).max(40), tipo: z.enum(["texto", "moneda", "entero", "fecha"]).default("texto") })).min(1).max(12),
  filas: z.array(z.array(celda).max(12)).max(5000),
});
const FMT = { moneda: '"C$" #,##0.00', entero: "#,##0", fecha: "dd/mm/yyyy", texto: "@" };
const AZUL = "FF1F3A68", AZUL_CLARO = "FFEAF0FA", GRIS = "FF5B6472";

reportes.post("/excel", asyncHandler(async (req, res) => {
  const d = excelSchema.parse(req.body);
  const wb = new ExcelJS.Workbook();
  wb.creator = d.empresa; wb.created = new Date();
  const ws = wb.addWorksheet(d.titulo.slice(0, 30), { views: [{ showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  const n = d.columnas.length;
  const ancho = d.columnas.map((c, i) => Math.min(48, Math.max(c.h.length + 4, ...d.filas.slice(0, 300).map((f) => String(f[i] ?? "").length + (c.tipo === "moneda" ? 6 : 2)), c.tipo === "fecha" ? 13 : 8)));
  ancho.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  let fila = 1;
  const unir = (r) => { if (n > 1) ws.mergeCells(r, 1, r, n); };
  ws.getCell(fila, 1).value = d.empresa; ws.getCell(fila, 1).font = { name: "Calibri", size: 11, bold: true, color: { argb: GRIS } }; unir(fila); fila += 1;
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
