// Asigna fotos reales (Pexels, licencia libre) a los productos que aún no tienen foto.
// Son fotos de referencia por forma, material y color: la óptica puede cambiarlas
// producto por producto desde Inventario. Se ejecuta con: npm run db:fotos
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";

const D = "/img/catalogo/";
const L = (ids) => ids.map((i) => `${D}p${i}.jpg`);
const G = {
  negra: L(["25389281", "33129356", "28211039", "29153398", "28368509", "40190528"]),
  metal: L(["13430485", "13430490", "3042732", "28881364", "29348783", "29395557", "27353349", "29074212"]),
  aviador: L(["32398468", "4226866", "9328548"]),
  redonda: L(["4226865", "28881361", "27399360", "947885", "26682029", "27471496", "26967133", "8859619"]),
  redondaMetal: L(["2530391", "8364550", "3042732"]),
  gato: L(["7357974", "7357979", "28616331"]),
  azul: L(["5465839"]),
  mixto: L(["4226875", "28295162", "28616331", "29074212"]),
};
const todas = Object.values(G).flat();
const de = (lista, n) => lista[n % lista.length];

export function fotoPara(p) {
  const t = (s) => (s ?? "").toLowerCase();
  const color = t(p.color), forma = t(p.forma), mat = t(p.material);
  const n = p.id;
  if (p.categoria === "estuches") return `${D}p16683295.jpg`;
  if (p.categoria === "spray-de-limpieza") return `${D}p5201928.jpg`;
  if (p.categoria !== "aros") return null;
  const metal = mat === "metal";
  if (forma.includes("aviador")) return de(G.aviador, n);
  if (forma.includes("gato")) return de(G.gato, n);
  if (forma.includes("redonda")) return metal ? de(G.redondaMetal, n) : de(G.redonda, n);
  if (forma.includes("oval")) return /azul/.test(color) ? de(G.azul, n) : de([...G.gato, ...G.redonda], n);
  if (forma.includes("cuadrada")) return metal ? de(G.metal, n) : /azul/.test(color) ? de(G.azul, n) : de(G.negra, n);
  if (metal) return de(G.metal, n);
  if (/azul/.test(color)) return de(G.azul, n);
  if (/rosa|morad|vino/.test(color)) return de(G.gato, n);
  if (/negro|gris/.test(color)) return de(G.negra, n);
  return de(todas, n * 7);
}

export async function asignarFotos({ sobrescribir = false } = {}) {
  const { rows } = await pool.query(`SELECT p.id, p.color, p.forma, p.material, c.slug AS categoria, p.imagen_url
                                     FROM productos p JOIN categorias_producto c ON c.id = p.categoria_id`);
  let n = 0;
  for (const p of rows) {
    if (p.imagen_url && !sobrescribir) continue;
    const url = fotoPara(p); if (!url) continue;
    await pool.query("UPDATE productos SET imagen_url = $2 WHERE id = $1", [p.id, url]); n++;
  }
  return n;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  asignarFotos({ sobrescribir: process.argv.includes("--todas") })
    .then((n) => { console.log(`Fotos asignadas: ${n}`); return pool.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
