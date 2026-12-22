import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";
import { migrate } from "./migrate.js";
import * as d from "./seed-data.js";
import { normalizar } from "../utils/text.js";
import { hashPassword, randomPassword } from "../utils/password.js";

// Idempotente: se puede ejecutar varias veces sin duplicar.
export async function seed() {
  await migrate();
  const inventario = JSON.parse(await readFile(new URL("./inventario-2026.json", import.meta.url), "utf8"));
  const client = await pool.connect();
  let adminInfo = null;
  try {
    await client.query("BEGIN");
    for (const [k, v, desc] of d.configuracion)
      await client.query("INSERT INTO configuracion (clave, valor, descripcion) VALUES ($1,$2,$3) ON CONFLICT (clave) DO NOTHING", [k, v, desc]);
    for (const n of d.proveedores) await client.query("INSERT INTO proveedores (nombre) SELECT $1::text WHERE NOT EXISTS (SELECT 1 FROM proveedores WHERE nombre = $1::text)", [n]);
    for (const n of d.tiposPago) await client.query("INSERT INTO tipos_pago (nombre) VALUES ($1) ON CONFLICT DO NOTHING", [n]);
    for (const n of d.tiposDocumento) await client.query("INSERT INTO tipos_documento (nombre) VALUES ($1) ON CONFLICT DO NOTHING", [n]);
    for (const t of d.tiposLente)
      await client.query("INSERT INTO tipos_lente (codigo,nombre,precio_base,orden) VALUES ($1,$2,$3,$4) ON CONFLICT (codigo) DO NOTHING", [t.codigo, t.nombre, t.precio, t.orden]);
    for (const m of d.materialesLente)
      await client.query("INSERT INTO materiales_lente (codigo,nombre,recargo) VALUES ($1,$2,$3) ON CONFLICT (codigo) DO NOTHING", [m.codigo, m.nombre, m.recargo]);
    for (const [i, t] of d.tratamientos.entries())
      await client.query("INSERT INTO tratamientos (nombre,precio,orden) VALUES ($1,$2,$3) ON CONFLICT (nombre) DO NOTHING", [t.nombre, t.precio, i + 1]);
    for (const c of d.categorias)
      await client.query(`INSERT INTO categorias_producto (slug,nombre,descripcion,orden) VALUES ($1,$2,$3,$4)
        ON CONFLICT (slug) DO UPDATE SET nombre=EXCLUDED.nombre, descripcion=EXCLUDED.descripcion, orden=EXCLUDED.orden`, [c.slug, c.nombre, c.descripcion, c.orden]);
    for (const s of d.servicios)
      await client.query(`INSERT INTO servicios (slug,nombre,resumen,detalle,duracion_min,orden) VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (slug) DO NOTHING`, [s.slug, s.nombre, s.resumen, s.detalle, s.duracion, s.orden]);


    // Inventario real entregado por el negocio (Excel 2026). Solo se importa una vez.
    let importados = 0;
    for (const it of inventario) {
      const { rows } = await client.query(
        `INSERT INTO productos (codigo, modelo, categoria_id, costo, busqueda)
         VALUES ($1,$2,(SELECT id FROM categorias_producto WHERE slug=$3),$4,$5)
         ON CONFLICT (codigo) DO NOTHING RETURNING id`,
        [it.codigo, it.modelo, it.categoria, it.costo, normalizar(it.codigo, it.modelo)]);
      if (!rows[0]) continue;
      importados++;
      if (it.entrada > 0)
        await client.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,costo_unitario,nota) VALUES ($1,'inicial',$2,$3,'Inventario inicial 2026 (Excel)')`, [rows[0].id, it.entrada, it.costo]);
      const diff = it.saldo - it.entrada;
      if (diff !== 0)
        await client.query(`INSERT INTO movimientos_inventario (producto_id,tipo,cantidad,costo_unitario,nota) VALUES ($1,'ajuste',$2,$3,'Salidas y ajustes del Excel 2026 hasta el saldo actual')`, [rows[0].id, diff, it.costo]);
    }

    const { rowCount } = await client.query("SELECT 1 FROM usuarios WHERE rol='administrador' LIMIT 1");
    if (!rowCount) {
      const pass = process.env.SEED_ADMIN_PASSWORD || randomPassword();
      const email = process.env.SEED_ADMIN_EMAIL || "leslievallecillo52@gmail.com";
      await client.query(
        `INSERT INTO usuarios (nombres,apellidos,email,password_hash,rol,debe_cambiar_password) VALUES ('Administrador','Óptica 2020',$1,$2,'administrador',true)`,
        [email, hashPassword(pass)]);
      adminInfo = { email, pass: process.env.SEED_ADMIN_PASSWORD ? "(la definida en SEED_ADMIN_PASSWORD)" : pass };
    }
    await client.query("COMMIT");
    console.log(`seed listo. Productos nuevos importados: ${importados}`);
    if (adminInfo) console.log(`\nUsuario administrador creado:\n  correo: ${adminInfo.email}\n  contraseña: ${adminInfo.pass}\n  (se pedirá cambiarla al entrar; anótala ahora, no se vuelve a mostrar)\n`);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seed().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
}
