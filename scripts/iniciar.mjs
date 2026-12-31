// Arranca todo con un solo comando:  npm run iniciar
// 1) instala lo que falte  2) enciende PostgreSQL  3) crea las tablas la primera vez  4) abre el sistema en el navegador
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { connect } from "node:net";
import { resolve } from "node:path";

const raiz = resolve(import.meta.dirname, "..");
const URL_SISTEMA = "http://localhost:5173/admin";
const paso = (t) => console.log(`\n=== ${t} ===`);
const fin = (t) => { console.error(`\nNo se pudo iniciar: ${t}`); process.exit(1); };
const npm = (args) => { const r = spawnSync(`npm ${args}`, { cwd: raiz, stdio: "inherit", shell: true }); if (r.status !== 0) fin(`falló "npm ${args}". El motivo está arriba.`); };
const abierto = (puerto) => new Promise((ok) => {
  const s = connect(puerto, "localhost"); s.once("connect", () => { s.destroy(); ok(true); }); s.once("error", () => ok(false));
});

if (Number(process.versions.node.split(".")[0]) < 20) fin(`se necesita Node.js 20 o más nuevo (tiene ${process.versions.node}). Descárguelo de https://nodejs.org`);
if (await abierto(4000) || await abierto(5173)) fin(`el puerto 4000 o el 5173 ya está en uso. Quizá el sistema ya está abierto en ${URL_SISTEMA}; si no, cierre la otra terminal.`);

if (!existsSync(resolve(raiz, "node_modules", "pg")) || !existsSync(resolve(raiz, "node_modules", "vite"))) { paso("Instalando dependencias (solo la primera vez)"); npm("install"); }

// El servidor en modo desarrollo no arranca si falta .env; se crea con los valores de ejemplo (no se toca si ya existe).
if (!existsSync(resolve(raiz, ".env"))) { paso("Creando el archivo .env"); copyFileSync(resolve(raiz, ".env.example"), resolve(raiz, ".env")); }

if (await abierto(5433)) paso("La base de datos ya estaba encendida");
else {
  paso("Encendiendo la base de datos");
  const bd = spawn(process.execPath, [resolve(raiz, "scripts", "dev-postgres.mjs")], { cwd: raiz, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((ok) => {
    bd.stdout.on("data", (d) => { process.stdout.write(d); if (String(d).includes("PostgreSQL listo")) ok(); });
    bd.once("exit", () => fin("la base de datos se cerró. El motivo está arriba."));
  });
}

const { default: pg } = await import("pg");
try { process.loadEnvFile(resolve(raiz, ".env")); } catch { /* sin .env se usan los valores de desarrollo */ }
const conexion = process.env.DATABASE_URL ?? "postgresql://optica:optica2020@localhost:5433/optica2020";
let bd = new pg.Client({ connectionString: conexion });
let lista = false;
try {
  try { await bd.connect(); } catch (e) {
    if (e.code !== "3D000") throw e;   // el primer arranque se cortó antes de crear la base: se crea ahora
    const u = new URL(conexion); const nombre = u.pathname.slice(1); u.pathname = "/postgres";
    const raizBd = new pg.Client({ connectionString: u.href });
    await raizBd.connect(); await raizBd.query(`CREATE DATABASE "${nombre.replaceAll('"', '""')}"`); await raizBd.end();
    bd = new pg.Client({ connectionString: conexion }); await bd.connect();
  }
  if ((await bd.query("SELECT to_regclass('public.usuarios') AS t")).rows[0].t) lista = (await bd.query("SELECT 1 FROM usuarios LIMIT 1")).rowCount > 0;
  await bd.end();
} catch (e) { fin(`no se pudo conectar a la base de datos: ${e.message}`); }
if (!lista) { paso("Creando las tablas y el inventario (solo la primera vez)"); npm("run db:setup"); }

paso("Iniciando el sistema");
spawn("npm run dev", { cwd: raiz, stdio: "inherit", shell: true }).once("exit", (c) => process.exit(c ?? 0));
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 500));
  if (await abierto(5173) && await abierto(4000)) {
    console.log(`\nListo: ${URL_SISTEMA}\nPara apagarlo: Ctrl+C en esta terminal.\n`);
    if (process.platform === "win32") spawn("cmd", ["/c", "start", "", URL_SISTEMA], { stdio: "ignore" });
    break;
  }
}
