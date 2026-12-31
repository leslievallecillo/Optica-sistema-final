// Pruebas de integración: levantan la API contra una base PostgreSQL aparte (<base>_test), que se crea y se borra aquí.
// Cada operación se comprueba con SQL directo. Requiere PostgreSQL encendido (npm run dev:db).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const base = new URL(process.env.DATABASE_URL ?? "postgresql://optica:optica2020@localhost:5433/optica2020");
if (!/^(localhost|127\.0\.0\.1)$/.test(base.hostname)) throw new Error("Las pruebas solo corren contra un PostgreSQL local");
const nombreBd = `${base.pathname.slice(1).replace(/_test$/, "")}_test`;
const urlTest = new URL(base); urlTest.pathname = `/${nombreBd}`;
const ADMIN = { email: "admin@pruebas.test", password: "Admin-Pruebas-2026" };
Object.assign(process.env, { DATABASE_URL: urlTest.href, NODE_ENV: "test", SEED_ADMIN_EMAIL: ADMIN.email, SEED_ADMIN_PASSWORD: ADMIN.password,
  CLOUDINARY_CLOUD_NAME: "", CLOUDINARY_API_KEY: "", CLOUDINARY_API_SECRET: "", IMGBB_API_KEY: "", SMTP_HOST: "", IMAGENES_LOCAL: "1" });

const servidorBd = async (sql) => {
  const u = new URL(base); u.pathname = "/postgres";
  const c = new pg.Client({ connectionString: u.href }); await c.connect();
  try { await c.query(sql); } finally { await c.end(); }
};

let server, url, pool, admin;
const sql = async (texto, p) => (await pool.query(texto, p)).rows;
const uno = async (texto, p) => (await sql(texto, p))[0];

function cliente() {
  let cookie = "";
  const f = async (metodo, ruta, body, extra = {}) => {
    const headers = { "X-Requested-With": "optica", ...(cookie && { Cookie: cookie }), ...extra.headers };
    if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
    const r = await fetch(`${url}/api${ruta}`, { method: metodo, headers, body: body instanceof FormData ? body : body && JSON.stringify(body) });
    const set = r.headers.get("set-cookie"); if (set) cookie = set.split(";")[0];
    const tipo = r.headers.get("content-type") ?? "";
    const json = tipo.includes("json") ? await r.json() : { bytes: (await r.arrayBuffer()).byteLength };
    return { status: r.status, data: json.data, meta: json.meta, error: json.error, bytes: json.bytes };
  };
  return f;
}
const bien = (r, estado = 200) => { assert.equal(r.status, estado, JSON.stringify(r.error)); return r.data; };
const mal = (r, estado, texto) => { assert.equal(r.status, estado, JSON.stringify(r.error ?? r.data)); if (texto) assert.match(JSON.stringify(r.error), texto); };

const cedula = (n) => { const b = `001010190${String(n).padStart(4, "0")}`; return b + "ABCDEFGHJKLMNPQRSTUVWXY"[Number(BigInt(b) % 23n)]; };
const persona = (n, extra = {}) => ({ tipo: "natural", nombreCompleto: "Prueba Cliente Uno", cedula: cedula(n), telefono: `8${n}14-7392`, direccion: "Barrio de prueba calle tres", correo: `cliente${n}@pruebas.test`, ...extra });
const proximoLunes = () => { const d = new Date(); d.setUTCDate(d.getUTCDate() + 7); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const subidas = [];

before(async () => {
  await servidorBd(`DROP DATABASE IF EXISTS ${nombreBd} WITH (FORCE)`);
  await servidorBd(`CREATE DATABASE ${nombreBd}`);
  const { seed } = await import("../src/db/seed.js");
  await seed();
  ({ pool } = await import("../src/db/pool.js"));
  const { createApp } = await import("../src/app.js");
  server = createApp().listen(0);
  url = `http://127.0.0.1:${server.address().port}`;
  admin = cliente();
});
after(async () => {
  server?.close(); await pool?.end();
  for (const s of subidas) { const f = fileURLToPath(new URL(`..${s}`, import.meta.url)); if (existsSync(f)) unlinkSync(f); }
  await servidorBd(`DROP DATABASE IF EXISTS ${nombreBd} WITH (FORCE)`);
});

test("sesión: sin entrar no hay acceso; clave mala falla; entrar y la cabecera anti-CSRF", async () => {
  mal(await admin("GET", "/admin/clientes"), 401);
  mal(await admin("POST", "/auth/login", { email: ADMIN.email, password: "incorrecta" }), 401);
  assert.equal((await uno("SELECT intentos_fallidos AS n FROM usuarios WHERE email=$1", [ADMIN.email])).n, 1);
  bien(await admin("POST", "/auth/login", ADMIN));
  mal(await admin("GET", "/admin/clientes"), 403, /cambiar tu contraseña/);
  bien(await admin("POST", "/auth/cambiar-password", { actual: ADMIN.password, nueva: "Admin-Nueva-2026" }));
  mal(await admin("POST", "/admin/clientes", persona(1), { headers: { "X-Requested-With": "otro" } }), 403);
  assert.equal((await uno("SELECT count(*)::int AS n FROM auditoria WHERE accion IN ('login','login_fallido')")).n, 2);
});

let clienteId, expedienteId, productoId, ventaId;

test("clientes: crear, validar, duplicar, editar y buscar", async () => {
  mal(await admin("POST", "/admin/clientes", { tipo: "natural", nombreCompleto: "X1" }), 400);
  const nuevo = bien(await admin("POST", "/admin/clientes", persona(2)), 201);
  clienteId = nuevo.id; expedienteId = nuevo.expedienteId;
  assert.equal((await uno("SELECT nombre_completo AS n FROM clientes WHERE id=$1", [clienteId])).n, "Prueba Cliente Uno");
  assert.ok(await uno("SELECT 1 FROM expedientes WHERE id=$1 AND cliente_id=$2", [expedienteId, clienteId]));
  mal(await admin("POST", "/admin/clientes", persona(2)), 409, /cédula/i);
  bien(await admin("PUT", `/admin/clientes/${clienteId}`, persona(2, { nombreCompleto: "Prueba Cliente Editado" })));
  assert.equal((await uno("SELECT nombre_completo AS n FROM clientes WHERE id=$1", [clienteId])).n, "Prueba Cliente Editado");
  assert.equal(bien(await admin("GET", "/admin/clientes?q=editado")).length, 1);
  mal(await admin("PUT", "/admin/clientes/99999", persona(3)), 404);
  mal(await admin("DELETE", "/admin/clientes/99999"), 404);
});

test("expedientes: llenar el examen y rechazar medidas fuera de rango", async () => {
  const exp = { clienteId, tipoLente: "monofocal", materiales: ["CR-39"], od: { esf: -1.5, eje: 90 }, oi: { esf: -1.25 } };
  mal(await admin("PUT", `/admin/expedientes/${expedienteId}`, { ...exp, od: { eje: 500 } }), 400, /EJE/);
  mal(await admin("PUT", `/admin/expedientes/${expedienteId}`, { ...exp, fechaExamen: "2099-01-01" }), 400, /futura/);
  bien(await admin("PUT", `/admin/expedientes/${expedienteId}`, exp));
  assert.equal(Number((await uno("SELECT od_esf FROM expedientes WHERE id=$1", [expedienteId])).od_esf), -1.5);
  assert.equal(bien(await admin("GET", `/admin/expedientes?clienteId=${clienteId}`)).length, 1);
  const otro = bien(await admin("POST", "/admin/expedientes", exp), 201);
  mal(await admin("DELETE", `/admin/expedientes/${otro.id}`), 404);   // los expedientes no se anulan
  assert.equal((await uno("SELECT estado FROM expedientes WHERE id=$1", [otro.id])).estado, "abierto");
});

test("inventario: producto, código repetido, ajuste, kardex, imagen y baja", async () => {
  const p = { codigo: "PRUEBA-01", modelo: "Montura de prueba", categoria: "aros", costo: 100, precioVenta: 500, stockMinimo: 1 };
  productoId = bien(await admin("POST", "/admin/inventario/productos", p), 201).id;
  mal(await admin("POST", "/admin/inventario/productos", p), 409, /código/);
  bien(await admin("PUT", `/admin/inventario/productos/${productoId}`, { ...p, precioVenta: 600 }));
  assert.equal(Number((await uno("SELECT precio_venta FROM productos WHERE id=$1", [productoId])).precio_venta), 600);
  bien(await admin("POST", `/admin/inventario/productos/${productoId}/ajuste`, { cantidad: 5, nota: "conteo de prueba" }));
  mal(await admin("POST", `/admin/inventario/productos/${productoId}/ajuste`, { cantidad: -50, nota: "conteo de prueba" }), 409);
  assert.equal((await uno("SELECT stock FROM productos WHERE id=$1", [productoId])).stock, 5);
  assert.equal(bien(await admin("GET", `/admin/inventario/productos/${productoId}/kardex`)).length, 1);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const form = new FormData(); form.append("imagen", new Blob([png], { type: "image/png" }), "a.png");
  const img = bien(await admin("POST", `/admin/inventario/productos/${productoId}/imagen`, form));
  subidas.push(img.imagenUrl);
  assert.equal((await uno("SELECT imagen_url AS u FROM productos WHERE id=$1", [productoId])).u, img.imagenUrl);
  // La subida no pierde quién la hizo.
  assert.ok(await uno("SELECT 1 FROM auditoria WHERE entidad='productos' AND despues ? 'imagen_url' AND usuario_id IS NOT NULL"));
  const falso = new FormData(); falso.append("imagen", new Blob(["no es una imagen de verdad"], { type: "image/png" }), "b.png");
  mal(await admin("POST", `/admin/inventario/productos/${productoId}/imagen`, falso), 400);
  assert.ok(bien(await admin("GET", "/catalog/products?q=PRUEBA-01")).length === 1);
});

test("compras y proveedores: suman existencias y anular las resta", async () => {
  const prov = { nombre: "Proveedor De Prueba", telefono: "2277-4913" };
  const provId = bien(await admin("POST", "/admin/compras/proveedores", prov), 201).id;
  mal(await admin("POST", "/admin/compras/proveedores", prov), 409, /proveedor/i);
  mal(await admin("PUT", "/admin/compras/proveedores/99999", prov), 404);
  mal(await admin("POST", "/admin/compras", { proveedorId: provId, items: [] }), 400);
  mal(await admin("POST", "/admin/compras", { proveedorId: provId, fecha: "2099-01-01", items: [{ productoId, cantidad: 1, costoUnitario: 1 }] }), 400, /futura/);
  const c = bien(await admin("POST", "/admin/compras", { proveedorId: provId, items: [{ productoId, cantidad: 3, costoUnitario: 120 }] }), 201);
  assert.equal((await uno("SELECT stock FROM productos WHERE id=$1", [productoId])).stock, 8);
  bien(await admin("POST", `/admin/compras/${c.id}/anular`));
  mal(await admin("POST", `/admin/compras/${c.id}/anular`), 409);
  assert.equal((await uno("SELECT stock FROM productos WHERE id=$1", [productoId])).stock, 5);
  assert.equal((await uno("SELECT estado FROM compras WHERE id=$1", [c.id])).estado, "anulada");
  // Producto nuevo dentro de la compra: se crea con su precio de venta y entra con las unidades compradas.
  const nuevo = { codigo: "NUEVO-EN-COMPRA", modelo: "Aro recién llegado", categoria: "aros", color: "Azul", precioVenta: 900 };
  bien(await admin("POST", "/admin/compras", { proveedorId: provId, items: [{ nuevo, cantidad: 4, costoUnitario: 300 }] }), 201);
  const p = await uno("SELECT stock, costo::float, precio_venta::float AS precio FROM productos WHERE codigo='NUEVO-EN-COMPRA'");
  assert.deepEqual(p, { stock: 4, costo: 300, precio: 900 });
  mal(await admin("POST", "/admin/compras", { items: [{ nuevo, cantidad: 1, costoUnitario: 1 }] }), 409, /código/);
  mal(await admin("POST", "/admin/compras", { items: [{ cantidad: 1, costoUnitario: 1 }] }), 400);
  bien(await admin("DELETE", `/admin/compras/proveedores/${provId}`));
  mal(await admin("DELETE", `/admin/compras/proveedores/${provId}`), 404);
});

test("ventas: stock, adelanto, cobros, anular y reactivar", async () => {
  const tipoPagoId = (await uno("SELECT id FROM tipos_pago ORDER BY id LIMIT 1")).id;
  const linea = { tipo: "producto", productoId, cantidad: 3 };
  mal(await admin("POST", "/admin/ventas", { clienteId, items: [] }), 400);
  mal(await admin("POST", "/admin/ventas", { clienteId, items: [linea, linea] }), 409, /Stock insuficiente/);
  mal(await admin("POST", "/admin/ventas", { clienteId, items: [linea], adelanto: 999999 }), 400, /adelanto/i);
  const v = bien(await admin("POST", "/admin/ventas", { clienteId, tipoPagoId, adelanto: 500, items: [{ ...linea, cantidad: 2 }, { tipo: "lente", expedienteId }] }), 201);
  ventaId = v.id;
  assert.equal((await uno("SELECT stock FROM productos WHERE id=$1", [productoId])).stock, 3);
  assert.equal((await uno("SELECT estado FROM expedientes WHERE id=$1", [expedienteId])).estado, "vendido");
  assert.equal(Number((await uno("SELECT pagado FROM ventas WHERE id=$1", [ventaId])).pagado), 500);
  mal(await admin("POST", `/admin/ventas/${ventaId}/pagos`, { monto: 999999, tipoPagoId }), 400, /excede/);

  bien(await admin("POST", `/admin/ventas/${ventaId}/anular`, { motivo: "error de prueba" }));
  assert.equal((await uno("SELECT stock FROM productos WHERE id=$1", [productoId])).stock, 5);
  assert.equal((await uno("SELECT estado FROM expedientes WHERE id=$1", [expedienteId])).estado, "abierto");
  mal(await admin("POST", `/admin/ventas/${ventaId}/pagos`, { monto: 1, tipoPagoId }), 409, /anulada/);
  bien(await admin("POST", `/admin/ventas/${ventaId}/reactivar`));
  assert.equal((await uno("SELECT stock FROM productos WHERE id=$1", [productoId])).stock, 3);

  const saldo = v.total - 500;
  bien(await admin("POST", `/admin/ventas/${ventaId}/pagos`, { monto: saldo, recibido: saldo + 100, tipoPagoId }), 201);
  const fin = await uno("SELECT estado, pagado, total FROM ventas WHERE id=$1", [ventaId]);
  assert.equal(fin.estado, "pagada"); assert.equal(Number(fin.pagado), Number(fin.total));
});

test("proveedor: el RUC es opcional", async () => {
  bien(await admin("POST", "/admin/compras/proveedores", { nombre: "Distribuidora Sin Ruc" }), 201);
  bien(await admin("POST", "/admin/compras/proveedores", { nombre: "Otra Sin Ruc", ruc: "" }), 201);
});

test("entregas, garantías y reclamos", async () => {
  const orden = await uno("SELECT o.id FROM ordenes_lente o JOIN venta_items i ON i.id=o.venta_item_id WHERE i.venta_id=$1", [ventaId]);
  const estado = (await uno("SELECT estado FROM ordenes_lente WHERE id=$1", [orden.id])).estado;
  mal(await admin("PATCH", `/admin/entregas/${orden.id}`, { estado: "entregado" }), 409);
  const flujo = ["taller", "solicitado", "en_proceso", "terminado", "entregado"];
  for (const e of flujo.slice(flujo.indexOf(estado) + 1)) bien(await admin("PATCH", `/admin/entregas/${orden.id}`, { estado: e }));
  const g = await uno("SELECT id FROM garantias WHERE orden_id=$1", [orden.id]);
  assert.ok(g, "la entrega crea la garantía");
  const r = bien(await admin("POST", `/admin/entregas/garantias/${g.id}/reclamos`, { motivo: "Se aflojó el tornillo" }), 201);
  mal(await admin("PATCH", `/admin/entregas/reclamos/${r.id}`, { estado: "resuelto" }), 400, /solución/);
  mal(await admin("PATCH", `/admin/entregas/reclamos/${r.id}`, { estado: "resuelto", solucion: "aaaaaaaaaa" }), 400);
  bien(await admin("PATCH", `/admin/entregas/reclamos/${r.id}`, { estado: "resuelto", solucion: "Se ajustó" }));
  assert.equal((await uno("SELECT estado FROM reclamos_garantia WHERE id=$1", [r.id])).estado, "resuelto");
  mal(await admin("PATCH", "/admin/entregas/reclamos/99999", { estado: "resuelto" }), 404);
  mal(await admin("POST", `/admin/ventas/${ventaId}/anular`, { motivo: "ya entregada" }), 409, /entregaron/);
});

test("citas: horario, choque de turno, referencias y cambios de estado", async () => {
  const prof = bien(await admin("GET", "/admin/citas/profesionales"))[0].id;
  const c = { clienteId, profesionalId: prof, fecha: proximoLunes(), hora: "10:00", motivo: "Examen visual" };
  mal(await admin("POST", "/admin/citas", { ...c, hora: "20:00" }), 400, /horario/i);
  mal(await admin("POST", "/admin/citas", { ...c, fecha: "2020-01-06" }), 400, /pasadas/);
  mal(await admin("POST", "/admin/citas", { ...c, clienteId: 99999 }), 400);
  const cita = bien(await admin("POST", "/admin/citas", c), 201);
  mal(await admin("POST", "/admin/citas", c), 409, /ocupado/);
  bien(await admin("PATCH", `/admin/citas/${cita.id}`, { estado: "cancelada" }));
  mal(await admin("PATCH", `/admin/citas/${cita.id}`, { hora: "11:00" }), 409);
  assert.equal((await uno("SELECT estado FROM citas WHERE id=$1", [cita.id])).estado, "cancelada");
});

test("ingresos, egresos y reportes salen de los registros", async () => {
  const g = bien(await admin("POST", "/admin/contabilidad/gastos", { categoria: "servicios", concepto: "Luz de prueba", monto: 250 }), 201);
  const r = bien(await admin("GET", "/admin/contabilidad/resumen"));
  const cobrado = Number((await uno("SELECT sum(monto) AS s FROM pagos WHERE NOT anulado")).s);
  assert.equal(r.ingresos, cobrado);
  assert.equal(r.gastos, 250);
  bien(await admin("DELETE", `/admin/contabilidad/gastos/${g.id}`));
  mal(await admin("DELETE", `/admin/contabilidad/gastos/${g.id}`), 404);
  assert.equal(bien(await admin("GET", "/admin/contabilidad/resumen")).gastos, 0);
  for (const v of ["ventas", "compras", "inventario", "utilidades", "kardex"]) assert.ok(bien(await admin("GET", `/admin/reportes/${v}`)).length > 0, v);
  const xlsx = await admin("POST", "/admin/exportar/excel", { titulo: "Ventas", columnas: [{ h: "Cliente" }], filas: [["Prueba"]] });
  assert.equal(xlsx.status, 200); assert.ok(xlsx.bytes > 2000);
  for (const ruta of ["/admin/inicio", "/admin/dashboard", "/admin/catalogos", "/admin/inventario/alertas", "/admin/ventas", "/admin/compras", "/admin/entregas", "/admin/entregas/garantias", "/admin/entregas/reclamos"]) bien(await admin("GET", ruta));
});

test("compras: se editan ajustando el inventario por la diferencia", async () => {
  const p = await uno("SELECT id, stock FROM productos WHERE activo ORDER BY id LIMIT 1");
  const linea = (cantidad) => ({ items: [{ productoId: p.id, cantidad, costoUnitario: 10 }] });
  const compra = bien(await admin("POST", "/admin/compras", linea(5)), 201);
  bien(await admin("PUT", `/admin/compras/${compra.id}`, linea(2)));
  assert.equal((await uno("SELECT stock FROM productos WHERE id = $1", [p.id])).stock, p.stock + 2);
  assert.equal(Number((await uno("SELECT total FROM compras WHERE id = $1", [compra.id])).total), 20);
  bien(await admin("POST", `/admin/compras/${compra.id}/anular`, {}));
  assert.equal((await uno("SELECT stock FROM productos WHERE id = $1", [p.id])).stock, p.stock);
  mal(await admin("PUT", `/admin/compras/${compra.id}`, linea(1)), 409, /anulada/);
});

test("cotizaciones: se modifican y no se anulan", async () => {
  const p = await uno("SELECT id FROM productos WHERE activo AND precio_venta > 0 ORDER BY id LIMIT 1");
  const base = { clienteNombre: "Persona de Prueba", productos: [{ productoId: p.id, cantidad: 1 }] };
  const q = bien(await admin("POST", "/admin/cotizaciones", base), 201);
  const r = bien(await admin("PUT", `/admin/cotizaciones/${q.id}`, { ...base, productos: [{ productoId: p.id, cantidad: 3 }] }));
  assert.equal(r.numero, q.numero);
  assert.equal(bien(await admin("GET", `/admin/cotizaciones/${q.id}/editar`)).productos[0].cantidad, 3);
  mal(await admin("POST", `/admin/cotizaciones/${q.id}/anular`, {}), 404);
});

test("los registros anulados se pueden volver a activar", async () => {
  const p = await uno("SELECT id, stock FROM productos WHERE activo ORDER BY id LIMIT 1");
  const compra = bien(await admin("POST", "/admin/compras", { items: [{ productoId: p.id, cantidad: 3, costoUnitario: 5 }] }), 201);
  bien(await admin("POST", `/admin/compras/${compra.id}/anular`, {}));
  bien(await admin("POST", `/admin/compras/${compra.id}/activar`, {}));
  assert.equal((await uno("SELECT stock FROM productos WHERE id = $1", [p.id])).stock, p.stock + 3);
  bien(await admin("POST", `/admin/compras/${compra.id}/anular`, {}));
  bien(await admin("DELETE", `/admin/inventario/productos/${p.id}`));
  bien(await admin("POST", `/admin/inventario/productos/${p.id}/activar`, {}));
  const prov = bien(await admin("POST", "/admin/compras/proveedores", { nombre: "Proveedor Activable" }), 201);
  bien(await admin("DELETE", `/admin/compras/proveedores/${prov.id}`));
  assert.ok(bien(await admin("GET", "/admin/compras/proveedores?anulados=1")).some((x) => x.id === prov.id));
  bien(await admin("POST", `/admin/compras/proveedores/${prov.id}/activar`, {}));
  const q = bien(await admin("POST", "/admin/cotizaciones", { clienteNombre: "Persona Activable", productos: [{ productoId: p.id, precio: 50 }] }), 201);
  await uno("UPDATE cotizaciones SET estado = 'anulada' WHERE id = $1 RETURNING id", [q.id]);   // anulada antes de quitar esa opción
  bien(await admin("POST", `/admin/cotizaciones/${q.id}/activar`, {}));
});

test("el código del producto sigue la secuencia de su categoría", async () => {
  const sig = bien(await admin("GET", "/admin/inventario/siguiente-codigo?categoria=aros")).codigo;
  const nuevo = bien(await admin("POST", "/admin/inventario/productos", { modelo: "Aro de secuencia", categoria: "aros", codigoAro: "rb-5154" }), 201);
  const p = bien(await admin("GET", `/admin/inventario/productos/${nuevo.id}`));
  assert.equal(p.codigo, sig);
  assert.equal(p.codigoAro, "RB-5154");
  const compra = bien(await admin("POST", "/admin/compras", { items: [1, 2].map((n) => ({ cantidad: n, costoUnitario: 5, nuevo: { modelo: `Aro comprado ${n}`, categoria: "aros", precioVenta: 20 } })) }), 201);
  assert.notEqual(compra.nuevos[0].codigo, compra.nuevos[1].codigo);
});

test("un expediente vendido se puede editar; al anular y activar su venta vuelve a quedar vendido", async () => {
  const cli = bien(await admin("POST", "/admin/clientes", persona(7)), 201);
  const exp = { clienteId: cli.id, beneficiario: { mismo: true }, tipoLente: "monofocal", materiales: [], od: { esf: "-1.00" }, oi: { esf: "-1.00" } };
  const e = bien(await admin("POST", "/admin/expedientes", exp), 201);
  const v = bien(await admin("POST", "/admin/ventas", { clienteId: cli.id, items: [{ tipo: "lente", expedienteId: e.id }] }), 201);
  bien(await admin("PUT", `/admin/expedientes/${e.id}`, { ...exp, od: { esf: "-2.00" } }));
  const venta = bien(await admin("GET", `/admin/ventas/${v.id}`));
  assert.equal(venta.total, v.total);
  assert.match(venta.items[0].detalle.medidas.od, /-2\.00/);
  mal(await admin("DELETE", `/admin/expedientes/${e.id}`), 404);
  bien(await admin("POST", `/admin/ventas/${v.id}/anular`, { motivo: "error de prueba" }));
  assert.equal(bien(await admin("GET", `/admin/expedientes/${e.id}`)).estado, "abierto");
  bien(await admin("POST", `/admin/ventas/${v.id}/reactivar`, {}));
  assert.equal(bien(await admin("GET", `/admin/ventas/${v.id}`)).estado, "abierta");
  assert.equal(bien(await admin("GET", `/admin/expedientes/${e.id}`)).estado, "vendido");
});

test("un cliente no se anula; uno anulado antes se puede activar con sus expedientes", async () => {
  const cli = bien(await admin("POST", "/admin/clientes", persona(5)), 201);
  const exp = { clienteId: cli.id, beneficiario: { mismo: true }, tipoLente: "monofocal", materiales: [], od: { esf: "-1.00" }, oi: { esf: "-1.00" } };
  const e = bien(await admin("POST", "/admin/expedientes", exp), 201);
  mal(await admin("DELETE", `/admin/clientes/${cli.id}`), 404);
  assert.equal((await uno("SELECT activo FROM clientes WHERE id = $1", [cli.id])).activo, true);
  await uno("UPDATE clientes SET activo = false WHERE id = $1 RETURNING id", [cli.id]);
  await uno("UPDATE expedientes SET estado = 'anulado', anulado_con_cliente = true WHERE id = $1 RETURNING id", [e.id]);
  assert.equal((await admin("POST", `/admin/expedientes/${e.id}/activar`, {})).status, 409);
  bien(await admin("POST", `/admin/clientes/${cli.id}/activar`, {}));
  assert.equal(bien(await admin("GET", `/admin/expedientes/${e.id}`)).estado, "abierto");
});

test("aros: se guardan sin definir para quién son y con modelos de números o letras sueltas", async () => {
  for (const modelo of ["B52", "1001", "J Y L", "Serie 5000"]) {
    const p = bien(await admin("POST", "/admin/inventario/productos", { modelo, categoria: "aros", genero: "", color: "Negro/Dorado" }), 201);
    assert.equal((await uno("SELECT genero FROM productos WHERE id = $1", [p.id])).genero, null);
  }
  mal(await admin("POST", "/admin/inventario/productos", { modelo: "<b>", categoria: "aros" }), 400, /símbolos/);
});

test("cuadre de caja: calcula lo esperado, exige motivo si no cuadra, no se repite y se puede reabrir", async () => {
  const efectivo = (await uno("SELECT id FROM tipos_pago WHERE nombre ILIKE '%efectivo%' LIMIT 1")).id;
  bien(await admin("POST", "/admin/contabilidad/gastos", { categoria: "transporte", concepto: "Taxi de prueba", monto: 40, tipoPagoId: efectivo }), 201);
  const d = bien(await admin("GET", "/admin/caja"));
  assert.equal(d.gastos, 40);
  const cobrado = Number((await uno("SELECT COALESCE(sum(p.monto),0) AS s FROM pagos p JOIN tipos_pago t ON t.id=p.tipo_pago_id WHERE NOT p.anulado AND t.nombre ILIKE '%efectivo%' AND p.fecha=$1", [d.fecha])).s);
  assert.equal(d.cobros, cobrado);
  const esperado = Math.round((100 + cobrado - 40 - d.compras.dia) * 100) / 100;
  const base = { fecha: d.fecha, fondoInicial: 100 };
  mal(await admin("POST", "/admin/caja", { ...base, contado: esperado - 5 }), 400, /diferencia/);
  mal(await admin("POST", "/admin/caja", { ...base, fecha: proximoLunes(), contado: 0 }), 400, /futuro/);
  const r = bien(await admin("POST", "/admin/caja", { ...base, contado: esperado - 5, observaciones: "Faltó cambio" }), 201);
  assert.equal(r.esperado, esperado); assert.equal(r.diferencia, -5);
  mal(await admin("POST", "/admin/caja", { ...base, contado: esperado }), 409, /cerrada/);
  const cierre = bien(await admin("GET", "/admin/caja")).cierre;
  bien(await admin("PUT", `/admin/caja/${cierre.id}`, { ...base, contado: esperado + d.compras.dia, comprasAlcance: "no" }));
  bien(await admin("POST", `/admin/caja/${cierre.id}/anular`, {}));
  assert.equal((await uno("SELECT count(*)::int AS n FROM cierres_caja WHERE NOT anulado")).n, 0);
  assert.ok(Array.isArray(bien(await admin("GET", "/admin/inicio")).avisos));
});

test("estadísticas y gastos del día en la caja", async () => {
  const antes = bien(await admin("GET", "/admin/contabilidad/estadisticas"));
  assert.ok(antes.ventas > 0 && antes.meses.length > 0 && antes.productos.length > 0);
  assert.equal(antes.ticket, Math.round((antes.vendido / antes.ventas) * 100) / 100);
  const fecha = bien(await admin("GET", "/admin/caja")).fecha;
  const efectivo = (await uno("SELECT id FROM tipos_pago WHERE nombre ILIKE '%efectivo%' LIMIT 1")).id;
  const g = bien(await admin("POST", "/admin/caja/gastos", { fecha, categoria: "otros", concepto: "Agua de prueba", monto: 15, tipoPagoId: efectivo }), 201);
  assert.ok(bien(await admin("GET", "/admin/caja")).listaGastos.some((x) => x.id === g.id));
  bien(await admin("DELETE", `/admin/caja/gastos/${g.id}`));
  assert.equal(bien(await admin("GET", "/admin/caja")).listaGastos.find((x) => x.id === g.id).anulado, true);
  bien(await admin("POST", `/admin/caja/gastos/${g.id}/activar`, {}));
  bien(await admin("PUT", `/admin/caja/gastos/${g.id}`, { categoria: "otros", concepto: "Agua corregida", monto: 20, tipoPagoId: efectivo }));
  bien(await admin("DELETE", `/admin/caja/gastos/${g.id}`));
});

test("sitio público: opciones de lente y seguimiento de pedido con número y teléfono", async () => {
  const anon = cliente();
  const l = bien(await anon("GET", "/lentes"));
  assert.ok(l.tipos.length && l.materiales.length);
  const v = await uno("SELECT v.numero, c.telefono FROM ventas v JOIN clientes c ON c.id = v.cliente_id WHERE c.telefono IS NOT NULL ORDER BY v.id LIMIT 1");
  const r = bien(await anon("POST", "/seguimiento", { numero: v.numero, telefono: v.telefono }));
  assert.equal(r.numero, v.numero); assert.equal(r.cliente, undefined);
  mal(await anon("POST", "/seguimiento", { numero: v.numero, telefono: "0000-0000" }), 404);
});

test("cotizaciones: el precio sale del inventario, se guarda y se vende una sola vez", async () => {
  const p = await uno("SELECT id, precio_venta::float AS precio, stock FROM productos WHERE activo AND precio_venta > 0 AND stock > 0 LIMIT 1");
  const base = { clienteNombre: "Persona De Mostrador", productos: [{ productoId: p.id, cantidad: 1, precio: 1 }], descuentoPct: 10 };
  mal(await admin("POST", "/admin/cotizaciones", { clienteNombre: "Persona De Mostrador" }), 400, /Agrega/);
  const c1 = bien(await admin("POST", "/admin/cotizaciones", base), 201);
  const d1 = bien(await admin("GET", `/admin/cotizaciones/${c1.id}`));
  assert.match(d1.numero, /^COT-\d{6}$/); assert.equal(d1.estado, "vigente"); assert.equal(d1.items[0].precio, p.precio);
  assert.equal(d1.total, Math.round(p.precio * 90) / 100);

  const c2 = bien(await admin("POST", "/admin/cotizaciones", base), 201);
  const cli = (await uno("SELECT id FROM clientes WHERE activo AND NOT es_afiliada ORDER BY id LIMIT 1")).id;
  await uno("UPDATE productos SET precio_venta = precio_venta + 100 WHERE id = $1 RETURNING id", [p.id]);
  const venta = { clienteId: cli, items: [{ tipo: "producto", productoId: p.id, cantidad: 1 }], cotizacionId: c2.id,
    tipoPagoId: (await uno("SELECT id FROM tipos_pago LIMIT 1")).id, tipoDocumentoId: (await uno("SELECT id FROM tipos_documento LIMIT 1")).id };
  const v = bien(await admin("POST", "/admin/ventas", venta), 201);
  assert.equal(Number((await uno("SELECT total FROM ventas WHERE id = $1", [v.id])).total), d1.total);
  assert.equal(bien(await admin("GET", `/admin/cotizaciones/${c2.id}`)).estado, "convertida");
  mal(await admin("POST", "/admin/ventas", venta), 409, /vigente/);
});

test("correos a clientes: el destinatario sale del registro y sin SMTP no se da por enviado", async () => {
  const c = bien(await admin("POST", "/admin/clientes", persona(9, { nombreCompleto: "Correo De Prueba" })), 201);
  const cot = bien(await admin("POST", "/admin/cotizaciones", { clienteId: c.id, clienteNombre: "Correo De Prueba", productos: [{ productoId: (await uno("SELECT id FROM productos WHERE activo AND precio_venta > 0 AND stock > 0 LIMIT 1")).id, cantidad: 1, precio: 1 }] }), 201);
  assert.ok(Array.isArray(bien(await admin("GET", `/admin/clientes/${c.id}/historial`))));
  const aviso = { de: "cotizacion", asunto: "Su cotización", mensaje: "Hola, esta es su cotización." };
  mal(await admin("POST", "/admin/correos", { ...aviso, id: cot.id }), 503);
  mal(await admin("POST", "/admin/correos", { ...aviso, id: 999999 }), 404);
  mal(await admin("POST", "/admin/correos", { ...aviso, id: cot.id, asunto: "a\r\nBcc: x@y.z" }), 400);
});

test("configuración, catálogo web y sitio público", async () => {
  const empresa = bien(await admin("GET", "/admin/config/empresa"));
  delete empresa.hosting;
  mal(await admin("PUT", "/admin/config/empresa", { ...empresa, facebook: "https://otro-sitio.com/x" }), 400);
  bien(await admin("PUT", "/admin/config/empresa", { ...empresa, nombre: "Óptica De Prueba", telefono: "2277-4913", whatsapp: "8877-6655", direccion: "Barrio de prueba calle tres", correo: "info@pruebas.test", horario: "Lunes a sábado" }));
  assert.equal(bien(await admin("GET", "/store")).business_name, "Óptica De Prueba");
  mal(await admin("PUT", "/admin/config/tienda", { color: "rojo" }), 400);
  mal(await admin("PUT", "/admin/config/tienda", { portada: { imagen: "javascript:alert(1)" } }), 400);
  bien(await admin("PUT", "/admin/config/tienda", { color: "#0f5e7a", anuncio: { activo: true, texto: "Semana de la visión" }, catalogo: { columnas: 4, precios: false } }));
  const tienda = bien(await admin("GET", "/store")).tienda;
  assert.equal(tienda.anuncio.texto, "Semana de la visión"); assert.equal(tienda.catalogo.columnas, 4); assert.equal(tienda.ficha.relacionados, true);
  const item = { seccion: "promociones", titulo: "Promoción de prueba", precio: 100 };
  const id = bien(await admin("POST", "/admin/config/catalogo-web", item), 201).id;
  assert.equal(bien(await admin("GET", "/web-catalog")).length, 1);
  bien(await admin("PUT", `/admin/config/catalogo-web/${id}`, { ...item, activo: false }));
  assert.equal(bien(await admin("GET", "/web-catalog")).length, 0);
  bien(await admin("DELETE", `/admin/config/catalogo-web/${id}`));
  for (const ruta of ["categorias", "tipos-pago", "tipos-documento"]) {
    const nuevo = bien(await admin("POST", `/admin/config/${ruta}`, { nombre: "Tipo de prueba" }), 201);
    mal(await admin("POST", `/admin/config/${ruta}`, { nombre: "Tipo de prueba" }), 409);
    bien(await admin("PUT", `/admin/config/${ruta}/${nuevo.id}`, { nombre: "Tipo de prueba dos", activo: false }));
  }
});

test("mensajes del sitio: se guardan, se atienden y se validan", async () => {
  const anonimo = cliente();
  mal(await anonimo("POST", "/inquiries", { name: "Ana", message: "Quiero una cita por favor" }), 400);
  const m = bien(await anonimo("POST", "/inquiries", { name: "Ana", phone: "8877-6655", message: "Quiero una cita por favor" }), 201);
  assert.ok(bien(await admin("GET", "/admin/consultas")).some((x) => x.id === m.id));
  bien(await admin("PATCH", `/admin/consultas/${m.id}`, { estado: "atendida" }));
  assert.equal((await uno("SELECT estado FROM consultas_web WHERE id=$1", [m.id])).estado, "atendida");
  mal(await admin("PATCH", "/admin/consultas/99999", { estado: "atendida" }), 404);
  const resp = { asunto: "Su cita", mensaje: "Con gusto le esperamos el lunes." };
  mal(await admin("POST", `/admin/consultas/${m.id}/responder`, { asunto: "", mensaje: "" }), 400);
  mal(await admin("POST", `/admin/consultas/${m.id}/responder`, resp), 400, /correo/);
  const con = bien(await anonimo("POST", "/inquiries", { name: "Ana", email: "ana@pruebas.test", message: "Quiero una cita por favor" }), 201);
  // Sin correo configurado no se marca como respondido.
  mal(await admin("POST", `/admin/consultas/${con.id}/responder`, resp), 503);
  assert.equal((await uno("SELECT estado FROM consultas_web WHERE id=$1", [con.id])).estado, "nueva");
});

test("usuarios, roles y sesiones", async () => {
  const u = { nombres: "Vera", apellidos: "Prueba", email: "vendedor@pruebas.test", rol: "vendedor", password: "Vendedor-2026-ok" };
  const uid = bien(await admin("POST", "/admin/usuarios", u), 201).id;
  mal(await admin("POST", "/admin/usuarios", u), 409);
  mal(await admin("POST", "/admin/usuarios", { ...u, email: "x@pruebas.test", password: "corta" }), 400);
  const vend = cliente();
  bien(await vend("POST", "/auth/login", { email: u.email, password: u.password }));
  bien(await vend("POST", "/auth/cambiar-password", { actual: u.password, nueva: "Vendedor-2027-ok" }));
  bien(await vend("GET", "/admin/clientes"));
  for (const ruta of ["/admin/usuarios", "/admin/auditoria", "/admin/compras", "/admin/contabilidad/resumen", "/admin/config/empresa"]) mal(await vend("GET", ruta), 403);
  mal(await vend("POST", "/admin/inventario/productos", {}), 403);
  mal(await vend("POST", `/admin/ventas/${ventaId}/anular`, { motivo: "sin permiso" }), 403);
  assert.ok(bien(await admin("GET", "/admin/sesiones")).some((s) => s.usuarioId === uid));
  const { password, ...sinClave } = u;
  bien(await admin("PUT", `/admin/usuarios/${uid}`, { ...sinClave, activo: false }));
  mal(await vend("GET", "/admin/clientes"), 401);
  mal(await vend("POST", "/auth/login", { email: u.email, password: "Vendedor-2027-ok" }), 401);
  mal(await admin("PUT", "/admin/usuarios/99999", { ...sinClave, activo: true }), 404);
});

test("auditoría: quién, qué, antes y después; filtros; y no se puede alterar", async () => {
  const fila = await uno("SELECT a.antes, a.despues, a.usuario_id, a.ip FROM auditoria a WHERE entidad='clientes' AND accion='editar' AND entidad_id=$1", [String(clienteId)]);
  assert.equal(fila.antes.nombre_completo, "Prueba Cliente Uno");
  assert.equal(fila.despues.nombre_completo, "Prueba Cliente Editado");
  assert.ok(fila.usuario_id && fila.ip);
  for (const [entidad, accion] of [["ventas", "crear"], ["ventas", "anular"], ["ventas", "reactivar"], ["compras", "anular"], ["productos", "desactivar"], ["usuarios", "desactivar"], ["catalogo_web", "eliminar"], ["gastos", "anular"]]) {
    if (entidad === "productos") bien(await admin("DELETE", `/admin/inventario/productos/${productoId}`));
    assert.ok(await uno("SELECT 1 FROM auditoria WHERE entidad=$1 AND accion=$2", [entidad, accion]), `${accion} ${entidad}`);
  }
  assert.equal(await uno("SELECT 1 FROM auditoria WHERE antes::text LIKE '%scrypt%' OR despues::text LIKE '%scrypt%'"), undefined, "sin contraseñas");
  const r = await admin("GET", "/admin/auditoria?entidad=clientes&accion=editar");
  assert.ok(bien(r).every((x) => x.entidad === "clientes" && x.accion === "editar"));
  assert.ok(r.meta.acciones.includes("login"));
  await assert.rejects(pool.query("DELETE FROM auditoria"), /no se pueden/);
  await assert.rejects(pool.query("UPDATE auditoria SET accion='x'"), /no se pueden/);
});

test("cerrar sesión deja de dar acceso", async () => {
  bien(await admin("POST", "/auth/logout"));
  mal(await admin("GET", "/admin/clientes"), 401);
});

test("entrar con Google: comprobante firmado, solo usuarios ya registrados", async () => {
  const { env } = await import("../src/config/env.js");
  const { generateKeyPairSync, sign } = await import("node:crypto");
  const g = cliente();
  mal(await g("POST", "/auth/google", { credential: "x".repeat(30) }), 503);
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const real = globalThis.fetch;
  globalThis.fetch = (u, o) => (String(u).startsWith("https://www.googleapis.com/")
    ? Promise.resolve(new Response(JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }] })))
    : real(u, o));
  env.googleClientId = "app.test";
  const { email } = await uno("SELECT email FROM usuarios WHERE activo ORDER BY id LIMIT 1");
  const firmar = (extra) => {
    const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const cuerpo = `${b({ alg: "RS256", kid: "k1" })}.${b({ iss: "https://accounts.google.com", aud: "app.test", exp: Math.floor(Date.now() / 1000) + 300, email, email_verified: true, ...extra })}`;
    return `${cuerpo}.${sign("RSA-SHA256", Buffer.from(cuerpo), privateKey).toString("base64url")}`;
  };
  try {
    mal(await g("POST", "/auth/google", { credential: firmar({ aud: "otra" }) }), 401);
    mal(await g("POST", "/auth/google", { credential: firmar({ exp: 1 }) }), 401);
    mal(await g("POST", "/auth/google", { credential: firmar({ email_verified: false }) }), 401);
    mal(await g("POST", "/auth/google", { credential: firmar({ email: "nadie@pruebas.test" }) }), 401, /no tiene acceso/);
    mal(await g("POST", "/auth/google", { credential: `${firmar({}).slice(0, -6)}AAAAAA` }), 401);
    assert.equal(bien(await g("POST", "/auth/google", { credential: firmar({}) })).email, email);
    bien(await g("GET", "/auth/me"));
  } finally { globalThis.fetch = real; env.googleClientId = ""; }
});
