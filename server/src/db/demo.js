// Datos de demostración: 20 registros por módulo para recorrer el sistema completo.
// Uso:  npm run db:demo        (solo desarrollo; no se ejecuta en producción)
// Para borrarlos:  npm run db:reset  y luego  npm run db:setup
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { pool } from "./pool.js";
import { migrate } from "./migrate.js";
import { normalizar } from "../utils/text.js";
import { hashPassword } from "../utils/password.js";
import { asignarFotos } from "./fotos.js";
const FOTOS_WEB = ["p28368509", "p7357979", "p13430490", "p40190528", "p7357974", "p9328548", "p28616331", "p5465839"].map((f) => `/img/catalogo/${f}.jpg`);

export const DEMO_PASSWORD = "Demo-Optica-2026";

// Generador pseudoaleatorio con semilla: los datos son siempre los mismos.
let s = 20260101;
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const step = (a, b, st) => +(a + Math.floor(rnd() * ((b - a) / st + 1)) * st).toFixed(2);
const hoy = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Managua" }) + "T12:00:00Z");
const iso = (d) => d.toISOString().slice(0, 10);
const dia = (n) => { const d = new Date(hoy); d.setUTCDate(d.getUTCDate() - n); return iso(d); };
const sumaDias = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const sumaMeses = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); };
const r2 = (n) => Math.round(n * 100) / 100;

const NOMBRES = ["María", "José", "Ana", "Carlos", "Lucía", "Fernando", "Karla", "Luis", "Sofía", "Daniel", "Gabriela", "Roberto", "Valeria", "Miguel", "Paola", "Andrés", "Daniela", "Jorge", "Camila", "Ricardo", "Elena", "Mauricio", "Rosa", "Esteban", "Natalia"];
const APELLIDOS = ["Gutiérrez", "Mendoza", "Rivas", "Castillo", "Zeledón", "Altamirano", "Pineda", "Obando", "Salgado", "Hernández", "Lacayo", "Cuadra", "Montenegro", "Espinoza", "Ruiz", "Blandón", "Chamorro", "Barrios", "Téllez", "Sandoval", "Arévalo", "Palacios", "Rocha", "Narváez"];
const BARRIOS = ["Altamira", "Villa Fontana", "Monseñor Lezcano", "Carretera Masaya km 7", "Bello Horizonte", "Reparto San Juan", "Linda Vista", "Villa Venezuela", "Ciudad Jardín", "Las Colinas", "Colonia Centroamérica", "Altos de Santo Domingo"];
const nombreCompleto = () => `${pick(NOMBRES)} ${pick(APELLIDOS)} ${pick(APELLIDOS)}`;
const usados = new Set();
const telefono = () => { let t; do { t = `${pick(["8", "7", "5"])}${int(100, 999)}-${int(1000, 9999)}`; } while (usados.has(t) || /(\d)\1{5}/.test(t)); usados.add(t); return t; };
// Cédula con prefijo de municipio real y letra de control calculada.
const cedulaDemo = (muni, nac, consecutivo) => {
  const base = `${muni}${iso(nac).slice(8)}${iso(nac).slice(5, 7)}${iso(nac).slice(2, 4)}${String(consecutivo).padStart(4, "0")}`;
  const letra = "ABCDEFGHJKLMNPQRSTUVWXY"[Number(BigInt(base) % 23n)];
  return `${base.slice(0, 3)}-${base.slice(3, 9)}-${base.slice(9)}${letra}`;
};

// ─── Imágenes de demostración (SVG liviano) ───
const FORMAS = {
  redonda: (x) => `<circle cx="${x}" cy="150" r="62"/>`,
  cuadrada: (x) => `<rect x="${x - 62}" y="102" width="124" height="96" rx="20"/>`,
  ovalada: (x) => `<ellipse cx="${x}" cy="150" rx="68" ry="50"/>`,
  aviador: (x, m) => `<path transform="${m ? `translate(${2 * 200} 0) scale(-1 1)` : ""}" d="M${x - 62} 112 Q${x} 92 ${x + 62} 112 Q${x + 68} 182 ${x + 8} 204 Q${x - 62} 190 ${x - 62} 112Z"/>`,
  "ojo de gato": (x, m) => `<path transform="${m ? `translate(${2 * 200} 0) scale(-1 1)` : ""}" d="M${x - 64} 122 Q${x - 18} 90 ${x + 62} 108 Q${x + 70} 172 ${x + 22} 198 Q${x - 40} 208 ${x - 62} 160Z"/>`,
};
const COLORES = [["#1c1c1c", "#6a7a8c"], ["#7a4b2a", "#b58a5a"], ["#c9a227", "#f0dc8a"], ["#2b4a7a", "#7fa3d6"], ["#8a1f2d", "#d98a94"], ["#2f6b4f", "#8cc7a8"], ["#5a5a5a", "#b8c0c8"], ["#a7567c", "#e8b4cf"]];
function svgAro(forma, [marco, lente]) {
  const f = FORMAS[forma];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img" aria-label="Armazón ${forma}"><g fill="${lente}" fill-opacity=".28" stroke="${marco}" stroke-width="9" stroke-linejoin="round">${f(118, false)}${f(282, true)}</g><g fill="none" stroke="${marco}" stroke-width="9" stroke-linecap="round"><path d="M180 140Q200 120 220 140"/><path d="M56 128 22 114M344 128l34-14"/></g></svg>`;
}
function svgBanner([a, b]) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 750"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="750" fill="url(#g)"/><g fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="22" stroke-linecap="round"><circle cx="400" cy="400" r="190"/><circle cx="800" cy="400" r="190"/><path d="M590 380Q600 340 610 380M210 330 90 290M990 330l120-40"/></g></svg>`;
}
function escribirImagenes() {
  const dir = resolve(fileURLToPath(new URL("../../../client/public/demo", import.meta.url)));
  mkdirSync(dir, { recursive: true });
  const aros = [];
  let n = 0;
  for (const forma of Object.keys(FORMAS)) for (const col of COLORES.slice(0, 5)) { n++; const f = `aro-${n}.svg`; writeFileSync(resolve(dir, f), svgAro(forma, col)); aros.push(`/demo/${f}`); }
  const banners = [];
  [["#c9a227", "#1c1c1c"], ["#2b4a7a", "#0f1b2e"], ["#8a1f2d", "#2a0d12"], ["#2f6b4f", "#0f2a1f"], ["#7a4b2a", "#2a1a0d"], ["#a7567c", "#2a1220"]].forEach((c, i) => { const f = `banner-${i + 1}.svg`; writeFileSync(resolve(dir, f), svgBanner(c)); banners.push(`/demo/${f}`); });
  return { aros, banners };
}

export async function demo() {
  if (process.env.NODE_ENV === "production") throw new Error("Los datos de demostración no se cargan en producción.");
  await migrate();
  const c = await pool.connect();
  const q = async (sql, p) => (await c.query(sql, p)).rows;
  const una = async (sql, p) => (await c.query(sql, p)).rows[0];
  try {
    await c.query("BEGIN");
    if (await una("SELECT 1 FROM configuracion WHERE clave = 'demo_cargado'")) { console.log("Los datos de demostración ya estaban cargados. Para empezar de nuevo: npm run db:reset y npm run db:setup."); await c.query("ROLLBACK"); return; }
    const img = escribirImagenes();
    const admin = await una("SELECT id FROM usuarios WHERE rol = 'administrador' ORDER BY id LIMIT 1");
    const tiposPago = (await q("SELECT id FROM tipos_pago WHERE activo")).map((x) => x.id);
    const tiposDoc = (await q("SELECT id FROM tipos_documento WHERE activo")).map((x) => x.id);
    const tratamientos = await q("SELECT id, nombre, precio::float FROM tratamientos ORDER BY orden");
    const tiposLente = await q("SELECT codigo, nombre, precio_base::float AS base FROM tipos_lente ORDER BY orden");
    const materiales = await q("SELECT codigo, recargo::float FROM materiales_lente");

    // ── Usuarios (20 en total con el administrador) ──
    const hash = hashPassword(DEMO_PASSWORD);
    const roles = ["gerente", "gerente", ...Array(6).fill("optometrista"), ...Array(11).fill("vendedor")];
    const usados = new Set();
    for (let i = 0; i < 19; i++) {
      const nombres = pick(NOMBRES); const apellidos = `${pick(APELLIDOS)} ${pick(APELLIDOS)}`;
      let email = `${normalizar(nombres)}.${normalizar(apellidos.split(" ")[0])}@optica2020.demo`.replace(/\s/g, "");
      while (usados.has(email)) email = email.replace("@", `${i}@`);
      usados.add(email);
      await c.query("INSERT INTO usuarios (nombres,apellidos,email,password_hash,rol,activo,ultimo_acceso) VALUES ($1,$2,$3,$4,$5,$6,$7)",
        [nombres, apellidos, email, hash, roles[i], i !== 18, i % 3 === 0 ? null : `${dia(int(0, 20))}T${String(int(8, 17)).padStart(2, "0")}:15:00-06:00`]);
    }
    const optometristas = (await q("SELECT id FROM usuarios WHERE rol = 'optometrista' AND activo")).map((x) => x.id);
    const vendedores = (await q("SELECT id FROM usuarios WHERE rol IN ('vendedor','gerente') AND activo")).map((x) => x.id);

    // ── Productos: completar datos que el Excel no trae (precio, color, forma, foto) ──
    const aros = await q("SELECT p.id, p.codigo, p.modelo, p.costo::float, p.stock FROM productos p JOIN categorias_producto k ON k.id = p.categoria_id WHERE k.slug = 'aros' ORDER BY p.id");
    const MAT = ["Acetato", "Metal", "TR-90", "Acetato y metal"]; const COL = ["Negro", "Carey", "Dorado", "Azul", "Rojo", "Verde", "Gris", "Rosa"];
    const GEN = ["mujer", "hombre", "unisex", "unisex", "ninos"]; const FOR = Object.keys(FORMAS);
    for (const [i, a] of aros.entries()) {
      await c.query(`UPDATE productos SET color = COALESCE(color,$2), material = COALESCE(material,$3), forma = COALESCE(forma,$4), genero = COALESCE(genero,$5), stock_minimo = CASE WHEN stock_minimo = 0 THEN 3 ELSE stock_minimo END,
        imagen_url = COALESCE(imagen_url,$6), descripcion = CASE WHEN descripcion = '' THEN $7 ELSE descripcion END WHERE id = $1`,
      [a.id, pick(COL), pick(MAT), FOR[i % FOR.length], pick(GEN), img.aros[i % img.aros.length], "Montura ligera y resistente, con ajuste cómodo para el uso diario."]);
    }
    await c.query("UPDATE productos SET precio_venta = LEAST(99999999, round(costo * 1.9 / 10) * 10) WHERE precio_venta IS NULL AND costo > 0");
    // El índice de búsqueda incluye el color: se rehace al ponerlo, para encontrar "negro" o "carey".
    for (const p of await q("SELECT id, codigo, modelo, color FROM productos")) await c.query("UPDATE productos SET busqueda = $2 WHERE id = $1", [p.id, normalizar(p.codigo, p.modelo, p.color)]);

    // ── Proveedor: solo Jigal (lo crea el seed) y 20 compras ──
    const jigal = await una("SELECT id FROM proveedores WHERE nombre = 'Jigal' ORDER BY id LIMIT 1");
    const provIds = Array(20).fill(jigal.id);
    const stockLocal = new Map(aros.map((a) => [a.id, a.stock]));
    for (let i = 0; i < 20; i++) {
      const fecha = dia(int(3, 150) + i);
      const compra = await una("INSERT INTO compras (proveedor_id,fecha,estado,usuario_id,nota) VALUES ($1,$2,'registrada',$3,$4) RETURNING id", [provIds[i], fecha, admin.id, "Compra de demostración"]);
      let total = 0;
      for (const a of [...aros].sort(() => rnd() - 0.5).slice(0, int(2, 4))) {
        const cant = int(3, 15); const costo = a.costo > 0 ? a.costo : 400;
        total += cant * costo;
        await c.query("INSERT INTO compra_detalles (compra_id,producto_id,cantidad,costo_unitario) VALUES ($1,$2,$3,$4)", [compra.id, a.id, cant, costo]);
        await c.query("INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,costo_unitario,referencia_tipo,referencia_id,usuario_id,nota,creado_en) VALUES ($1,'compra',$2,$3,'compra',$4,$5,'Compra de demostración',$6)", [a.id, cant, costo, compra.id, admin.id, `${fecha}T10:00:00-06:00`]);
        stockLocal.set(a.id, (stockLocal.get(a.id) ?? 0) + cant);
      }
      await c.query("UPDATE compras SET total = $2 WHERE id = $1", [compra.id, r2(total)]);
    }

    // ── Clientes (20) ──
    const clientes = [];
    for (let i = 0; i < 20; i++) {
      if (i >= 18) {
        const razon = i === 18 ? "Constructora Los Robles S.A." : "Colegio Nuevo Horizonte";
        const r = await una(`INSERT INTO clientes (tipo,razon_social,ruc,giro_negocio,representante_legal,es_afiliada,descuento_corporativo,direccion,telefono,correo,busqueda)
          VALUES ('juridico',$1,$2,$3,$4,true,$5,$6,$7,$8,$9) RETURNING id`, [razon, `J03100000000${i}`, i === 18 ? "Construcción" : "Educación", nombreCompleto(), i === 18 ? 5 : 10, `${pick(BARRIOS)}, Managua`, telefono(), `contacto${i}@empresa-demo.test`, normalizar(razon, `J03100000000${i}`)]);
        clientes.push({ id: r.id, juridico: true });
        continue;
      }
      const nombre = nombreCompleto(); const nac = new Date(hoy); nac.setUTCFullYear(nac.getUTCFullYear() - int(17, 68));
      const ced = cedulaDemo(["001", "003", "008", "081", "161", "201", "281", "401"][i % 8], nac, 1 + i * 7);
      const r = await una(`INSERT INTO clientes (tipo,nombre_completo,cedula,direccion,telefono,correo,busqueda) VALUES ('natural',$1,$2,$3,$4,$5,$6) RETURNING id`,
        [nombre, ced, `${pick(BARRIOS)}, Managua`, telefono(), i % 2 ? `${normalizar(nombre.split(" ")[0])}${i}@correo-demo.test` : null, normalizar(nombre, ced, "")]);
      clientes.push({ id: r.id, nombre, ced, edad: new Date(hoy).getUTCFullYear() - nac.getUTCFullYear() });
    }
    const naturales = clientes.filter((x) => !x.juridico);
    const empresas = clientes.filter((x) => x.juridico);
    for (const [k, cli] of naturales.slice(0, 6).entries())
      await c.query("UPDATE clientes SET empresa_id = $1 WHERE id = $2", [empresas[k % 2].id, cli.id]);

    // ── Expedientes (30): 20 entregados (con garantía), 6 en taller y 4 abiertos para importar en una venta ──
    const diasExamen = [...Array.from({ length: 20 }, (_, i) => 18 + i * 21 + int(0, 8)), 2, 4, 6, 9, 11, 14, 1, 3, 5, 7];
    const MOT = ["La lente se rayó con el uso normal", "Los lentes quedaron flojos de la montura", "Molestia al caminar con los lentes nuevos", "Se desprendió el tratamiento antirreflejo", "Se aflojó un tornillo de la varilla", "Visión borrosa de cerca, pide revisión"];
    const SOL = ["Se reemplazó el lente sin costo", "Ajuste de montura realizado", "Se programó nuevo examen", null, "Cambio de tornillo y limpieza"];
    let nEntregados = 0;
    for (let k = 0; k < 30; k++) {
      const entregado = k < 20;
      const cli = naturales[k % naturales.length];
      const examen = dia(diasExamen[k]);
      const mismo = k % 4 !== 3; const hijo = !mismo;
      const beneficiario = mismo ? cli.nombre : nombreCompleto();
      const edad = mismo ? cli.edad : int(7, 15);
      const presbicia = edad >= 42;
      const tipo = presbicia ? pick(tiposLente.slice(1)) : tiposLente[0];
      const mats = rnd() > 0.65 ? ["Policarbonato"] : ["CR-39"];
      const trat = pick(tratamientos);
      const aro = pick(aros.filter((a) => (stockLocal.get(a.id) ?? 0) > 2));
      const sph = () => step(-6, 3, 0.25); const cil = () => -step(0, 2.5, 0.25);
      const add = presbicia ? step(1, 3, 0.25) : null;
      const e = await una(`INSERT INTO expedientes (cliente_id,beneficiario_nombre,beneficiario_cedula,parentesco,beneficiario_busqueda,fecha_examen,optometrista_id,
          od_esf,od_cil,od_eje,od_add,od_prisma,od_av,od_dp,od_alt, oi_esf,oi_cil,oi_eje,oi_add,oi_prisma,oi_av,oi_dp,oi_alt,
          tipo_lente,materiales,tratamiento_id,observaciones,producto_id,codigo_aro,estado,creado_por)
        VALUES ($1,$2,$3,$4,$5,$6,$7, $8,$9,$10,$11,$12,$13,$14,$15, $16,$17,$18,$19,$20,$21,$22,$23, $24,$25,$26,$27,$28,$29,'abierto',$30) RETURNING id`,
      [cli.id, beneficiario, mismo ? cli.ced : null, hijo ? pick(["Hijo", "Hija", "Madre", "Padre", "Hermano"]) : null, normalizar(beneficiario, mismo ? cli.ced : ""), examen, pick(optometristas),
        sph(), cil(), int(0, 36) * 5, add, rnd() > 0.9 ? "1 BS" : null, pick(["20/20", "20/25", "20/30", "20/40"]), step(29, 33, 0.5), step(18, 24, 0.5),
        sph(), cil(), int(0, 36) * 5, add, null, pick(["20/20", "20/25", "20/30", "20/40"]), step(29, 33, 0.5), step(18, 24, 0.5),
        tipo.codigo, mats, trat.id, pick([null, "Usa lentes desde hace varios años", "Prefiere montura liviana", "Trabaja frente a computadora", "Control anual"]), aro.id, aro.codigo, pick(vendedores)]);
      if (k >= 26) continue; // expedientes abiertos, listos para importar en una venta
      // Venta
      const base = tipo.base; const rec = mats.reduce((t, m) => t + (materiales.find((x) => x.codigo === m)?.recargo ?? 0), 0);
      const precioLente = r2(base + rec + trat.precio);
      const precioAro = Number((await una("SELECT precio_venta::float AS p FROM productos WHERE id = $1", [aro.id])).p);
      const fechaVenta = sumaDias(examen, int(0, 3)) > iso(hoy) ? iso(hoy) : sumaDias(examen, int(0, 3));
      const total = r2(precioLente + precioAro);
      const v = await una("INSERT INTO ventas (cliente_id,tipo_documento_id,usuario_id,fecha,subtotal,total,nota) VALUES ($1,$2,$3,$4,$5,$5,'Venta de demostración') RETURNING id", [cli.id, pick(tiposDoc), pick(vendedores), fechaVenta, total]);
      const det = { expedienteId: e.id, descripcion: `${tipo.nombre}, ${mats.join(" + ")}, ${trat.nombre}`, tratamiento: trat.nombre, tipoLente: tipo.nombre, materiales: mats, montura: aro.codigo, desglose: { tipo: base, materiales: rec, tratamiento: trat.precio }, precio: precioLente };
      const itL = await una("INSERT INTO venta_items (venta_id,tipo,expediente_id,descripcion,detalle,cantidad,precio_unitario,subtotal) VALUES ($1,'lente',$2,$3,$4,1,$5,$5) RETURNING id",
        [v.id, e.id, `Lentes ${det.descripcion} (${beneficiario})`, JSON.stringify(det), precioLente]);
      await c.query("INSERT INTO venta_items (venta_id,tipo,producto_id,descripcion,cantidad,precio_unitario,subtotal,costo_unitario) VALUES ($1,'producto',$2,$3,1,$4,$4,$5)", [v.id, aro.id, `Aro ${aro.modelo} (${aro.codigo})`, precioAro, aro.costo]);
      await c.query("INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,referencia_tipo,referencia_id,usuario_id,nota,creado_en) VALUES ($1,'venta',-1,'venta',$2,$3,'Venta de demostración',$4)", [aro.id, v.id, admin.id, `${fechaVenta}T11:00:00-06:00`]);
      stockLocal.set(aro.id, stockLocal.get(aro.id) - 1);
      // Pagos: adelanto 50 % y, si ya se entregó, el resto
      const adelanto = r2(total / 2);
      await c.query("INSERT INTO pagos (venta_id,tipo_pago_id,monto,es_adelanto,fecha,usuario_id) VALUES ($1,$2,$3,true,$4,$5)", [v.id, pick(tiposPago), adelanto, fechaVenta, admin.id]);
      const estados = ["taller", "solicitado", "en_proceso", "terminado", "terminado", "en_proceso"];
      let fechaEntrega = null;
      if (entregado) {
        fechaEntrega = sumaDias(fechaVenta, int(7, 14)); if (fechaEntrega > iso(hoy)) fechaEntrega = iso(hoy);
        await c.query("INSERT INTO pagos (venta_id,tipo_pago_id,monto,es_adelanto,fecha,usuario_id) VALUES ($1,$2,$3,false,$4,$5)", [v.id, pick(tiposPago), r2(total - adelanto), fechaEntrega, admin.id]);
      }
      const o = await una(`INSERT INTO ordenes_lente (venta_item_id,expediente_id,estado,fecha_estimada,fecha_entrega,entregado_por) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [itL.id, e.id, entregado ? "entregado" : estados[k - 20], sumaDias(fechaVenta, 10), fechaEntrega, entregado ? pick(vendedores) : null]);
      await c.query("UPDATE expedientes SET estado = 'vendido', renovar_en = $2 WHERE id = $1", [e.id, entregado ? sumaMeses(fechaEntrega, 12) : null]);
      if (entregado) {
        const fin = sumaMeses(fechaEntrega, 6);
        const g = await una("INSERT INTO garantias (orden_id,fecha_inicio,fecha_fin,estado) VALUES ($1,$2,$3,$4) RETURNING id", [o.id, fechaEntrega, fin, fin < iso(hoy) ? "vencida" : "vigente"]);
        const fr = sumaDias(fechaEntrega, int(5, 60)); const fRec = fr > iso(hoy) ? iso(hoy) : fr;
        const est = ["pendiente", "en_proceso", "resuelto", "resuelto", "rechazado"][nEntregados % 5];
        await c.query("INSERT INTO reclamos_garantia (garantia_id,fecha,motivo,solucion,estado,usuario_id) VALUES ($1,$2,$3,$4,$5,$6)", [g.id, fRec, MOT[nEntregados % MOT.length], est === "resuelto" ? pick(SOL.filter(Boolean)) : null, est, pick(vendedores)]);
        nEntregados++;
      }
    }
    // ── Citas (20): pasadas y próximas, en horario de atención ──
    const horas = (sab) => { const o = []; for (let h = 9; h <= (sab ? 14 : 17); h++) { o.push(`${String(h).padStart(2, "0")}:00`, `${String(h).padStart(2, "0")}:30`); } return o; };
    const ocupado = new Set(); let citas = 0; let desplazamiento = -8;
    while (citas < 20) {
      const f = sumaDias(iso(hoy), desplazamiento++);
      const dow = new Date(`${f}T12:00:00Z`).getUTCDay();
      if (dow === 0) continue;
      for (const _ of [0, 1]) {
        if (citas >= 20) break;
        const opt = pick(optometristas); const hora = pick(horas(dow === 6));
        if (ocupado.has(`${opt}|${f}|${hora}`)) continue;
        ocupado.add(`${opt}|${f}|${hora}`);
        const cli = pick(naturales); const pasada = f < iso(hoy);
        const estado = pasada ? pick(["atendida", "atendida", "atendida", "no_asistio", "cancelada"]) : pick(["programada", "confirmada"]);
        await c.query("INSERT INTO citas (cliente_id,beneficiario_nombre,optometrista_id,fecha,hora,motivo,estado,creado_por) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
          [cli.id, cli.nombre, opt, f, hora, pick(["Examen visual", "Examen visual", "Control de lentes", "Revisión de graduación", "Entrega de lentes"]), estado, admin.id]);
        citas++;
      }
    }

    // ── Gastos (20) ──
    const GAS = [["alquiler", "Alquiler del local", 12000], ["servicios", "Energía eléctrica", 1850], ["servicios", "Agua potable", 420], ["servicios", "Internet y teléfono", 950],
      ["salarios", "Salarios del personal", 18500], ["transporte", "Envío de mercadería", 600], ["publicidad", "Publicidad en redes", 1500], ["mantenimiento", "Limpieza y mantenimiento", 700],
      ["impuestos", "Impuestos municipales", 1300], ["otros", "Papelería y útiles", 380]];
    for (let i = 0; i < 20; i++) {
      const g = GAS[i % GAS.length];
      await c.query("INSERT INTO gastos (fecha,categoria,concepto,monto,tipo_pago_id,usuario_id) VALUES ($1,$2,$3,$4,$5,$6)", [dia(int(1, 160)), g[0], g[1], r2(g[2] * (0.85 + rnd() * 0.3)), pick(tiposPago), admin.id]);
    }

    // ── Mensajes del sitio (20) ──
    const ASU = [["Solicitud de cita", "Quisiera una cita para examen de la vista esta semana."], ["Consulta", "¿Atienden sin cita previa los sábados?"], ["Consulta de producto", "¿Tienen disponible este modelo en color negro?"], ["Consulta", "¿Cuánto cuesta un examen visual completo?"], ["Otro", "Quiero cotizar lentes progresivos para mi papá."]];
    for (let i = 0; i < 20; i++) {
      const [asunto, msg] = ASU[i % ASU.length]; const n = nombreCompleto();
      await c.query("INSERT INTO consultas_web (nombre,correo,telefono,asunto,mensaje,producto_id,estado,creado_en) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [n, i % 3 ? `${normalizar(n.split(" ")[0])}${i}@correo-demo.test` : null, i % 3 === 0 ? telefono() : null, asunto, msg, asunto === "Consulta de producto" ? pick(aros).id : null, ["nueva", "nueva", "atendida", "archivada"][i % 4], `${dia(int(0, 40))}T${String(int(8, 19)).padStart(2, "0")}:20:00-06:00`]);
    }

    // ── Catálogo web (20): destacados, promociones y otros, con imagen ──
    const WEB = [
      ["destacados", "Monturas de acetato", "Livianas, resistentes y en varios colores.", 700, null], ["destacados", "Estilo aviador", "Un clásico que nunca pasa de moda.", 950, null], ["destacados", "Ojo de gato", "Para quien quiere destacar.", 890, null], ["destacados", "Aros para niños", "Flexibles y seguros para el día a día.", 650, null],
      ["destacados", "Metal ligero", "Delgados, cómodos y elegantes.", 800, null], ["destacados", "Colores de temporada", "Rojo, azul y verde en edición limitada.", 880, null], ["destacados", "Línea ejecutiva", "Sobrios para la oficina.", 1100, null], ["destacados", "Montura todo terreno", "TR-90: casi imposible de romper.", 990, null],
      ["promociones", "2x1 en monturas seleccionadas", "Lleva dos y paga una. Mientras haya existencias.", null, "2x1"], ["promociones", "Examen visual sin costo", "Al comprar tus lentes completos.", null, "Gratis"], ["promociones", "Descuento por familia", "Más descuento al comprar para tres o más personas.", null, "-15 %"], ["promociones", "Antirreflejo de regalo", "Con lentes progresivos digitales.", null, "Regalo"],
      ["promociones", "Estudiantes", "Presenta tu carnet y obtén descuento.", null, "-10 %"], ["promociones", "Cliente frecuente", "Tu segunda montura con descuento.", null, "-20 %"], ["promociones", "Cambia tu montura", "Trae tu receta vigente y renueva tu marco.", 600, null], ["promociones", "Día de la madre", "Montura y estuche de regalo.", null, "Estuche gratis"],
      ["otros", "Estuches rígidos", "Protege tus lentes en el bolso.", 120, null], ["otros", "Spray de limpieza", "Sin rayar ni dejar marcas.", 90, null], ["otros", "Cordones y lanillas", "Para no perder tus lentes.", 60, null], ["otros", "Nariceras y repuestos", "Ajustes para que sigan cómodos.", 35, null],
    ];
    for (const [i, w] of WEB.entries())
      await c.query("INSERT INTO catalogo_web (seccion,titulo,descripcion,precio,etiqueta,imagen_url,orden) VALUES ($1,$2,$3,$4,$5,$6,$7)", [w[0], w[1], w[2], w[3], w[4], FOTOS_WEB[i % FOTOS_WEB.length], i]);

    // ── Auditoría (20 movimientos de ejemplo) ──
    const ACC = [["login", "sesiones"], ["crear", "clientes"], ["crear", "expedientes"], ["crear", "ventas"], ["pago", "ventas"], ["orden_entregado", "ordenes_lente"], ["crear", "compras"], ["editar", "productos"], ["imagen", "productos"], ["logo", "empresa"]];
    for (let i = 0; i < 20; i++) {
      const [a, e] = ACC[i % ACC.length];
      await c.query("INSERT INTO auditoria (usuario_id,accion,entidad,entidad_id,ip,creado_en) VALUES ($1,$2,$3,$4,'127.0.0.1',$5)", [pick([admin.id, ...vendedores]), a, e, String(int(1, 20)), `${dia(int(0, 30))}T${String(int(8, 18)).padStart(2, "0")}:${String(int(10, 59))}:00-06:00`]);
    }

    await c.query("UPDATE configuracion SET valor = '450000' WHERE clave = 'caja_inicial'");   // demo: caja con que abre el negocio, para que el efectivo no salga negativo
    await c.query("INSERT INTO configuracion (clave,valor,descripcion) VALUES ('demo_cargado',$1,'Datos de demostración cargados con npm run db:demo')", [iso(hoy)]);
    await c.query("COMMIT");
    await asignarFotos({ sobrescribir: true });
    const n = async (t) => (await una(`SELECT count(*)::int AS n FROM ${t}`)).n;
    console.log(`\nDatos de demostración cargados:\n  usuarios ${await n("usuarios")} · clientes ${await n("clientes")} · expedientes ${await n("expedientes")} · citas ${await n("citas")}\n  ventas ${await n("ventas")} · entregas ${await n("ordenes_lente")} · garantías ${await n("garantias")} · reclamos ${await n("reclamos_garantia")}\n  proveedores ${await n("proveedores")} (solo Jigal) · gastos ${await n("gastos")} · compras ${await n("compras")} · mensajes ${await n("consultas_web")} · catálogo web ${await n("catalogo_web")} · auditoría ${await n("auditoria")}\n\nUsuarios de prueba (contraseña ${DEMO_PASSWORD}): mira la pantalla Seguridad > Usuarios.\n`);
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) demo().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
