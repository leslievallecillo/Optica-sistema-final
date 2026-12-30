import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, descargar } from "../lib/api.js";
import { fmtDate, money } from "../lib/format.js";
import { useNegocio, LOGO_BASE } from "../lib/store.js";
import { useAuth } from "./Auth.jsx";
import { Button, useToast } from "./ui.jsx";
import Icon from "./Icon.jsx";

// Recorre todas las páginas de un listado para exportar el total y no solo lo que se ve.
export async function todasLasPaginas(ruta) {
  const filas = [];
  for (let page = 1; page <= 50; page += 1) {
    const r = await api(`${ruta}${ruta.includes("?") ? "&" : "?"}page=${page}&limit=100`);
    filas.push(...r.data);
    if (!r.meta || page >= r.meta.pages) break;
  }
  return filas;
}

const vacio = (v) => v === null || v === undefined || v === "";
const texto = (v, tipo) => (vacio(v) ? "" : tipo === "moneda" && typeof v === "number" ? money(v) : tipo === "fecha" ? fmtDate(v) : String(v));
const derecha = (t) => (t === "moneda" || t === "entero" ? "r" : "");

function Documento({ titulo, filtros, totales, columnas, filas }) {
  const n = useNegocio(); const { user } = useAuth();
  return (
    <article className="rep-doc">
      <header className="rep-doc__head">
        <img src={n?.logoUrl || LOGO_BASE} alt="" className="rep-doc__logo" />
        <div className="rep-doc__co">
          <strong>{n?.business_name ?? "Óptica 2020"}</strong>
          {n?.ruc && <span>RUC: {n.ruc}</span>}
          {n?.address && <span>{n.address}</span>}
          <span>{[n?.phone && `Tel. ${n.phone}`, n?.email].filter(Boolean).join("  ·  ")}</span>
        </div>
        <div className="rep-doc__meta"><span>Emitido el {new Date().toLocaleString("es-NI", { dateStyle: "long", timeStyle: "short" })}</span><span>Por {user ? `${user.nombres} ${user.apellidos}` : ""}</span></div>
      </header>
      <h1 className="rep-doc__title">{titulo}</h1>
      {filtros.length > 0 && <p className="rep-doc__filters">{filtros.join("  ·  ")}</p>}
      {totales.length > 0 && <dl className="rep-doc__tot">{totales.map(([k, v, t]) => <div key={k}><dt>{k}</dt><dd>{texto(v, t)}</dd></div>)}</dl>}
      <table className="rep-doc__table">
        <thead><tr>{columnas.map(([h, , t]) => <th key={h} className={derecha(t)}>{h}</th>)}</tr></thead>
        <tbody>{filas.map((f, i) => <tr key={i}>{columnas.map(([h, , t], j) => <td key={h} className={derecha(t)}>{texto(f[j], t)}</td>)}</tr>)}</tbody>
      </table>
      <p className="rep-doc__count">{filas.length} {filas.length === 1 ? "registro" : "registros"}</p>
      <footer className="rep-doc__sign"><div><span>Elaborado por</span></div><div><span>Revisado por</span></div></footer>
    </article>
  );
}

// Excel no admite WebP: el logo se convierte a PNG en el navegador. Si no se puede leer, se exporta sin logo.
function logoPng(url) {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 160;
        const g = c.getContext("2d");
        if (url === LOGO_BASE) { g.fillStyle = "#14110d"; g.beginPath(); g.arc(80, 80, 80, 0, Math.PI * 2); g.fill(); }
        const e = (url === LOGO_BASE ? 144 : 160) / Math.max(img.naturalWidth, img.naturalHeight);
        g.drawImage(img, (160 - img.naturalWidth * e) / 2, (160 - img.naturalHeight * e) / 2, img.naturalWidth * e, img.naturalHeight * e);
        ok(c.toDataURL("image/png"));
      } catch { ok(undefined); }
    };
    img.onerror = () => ok(undefined);
    img.src = url;
  });
}

// Botones PDF y Excel con el mismo diseño en todo el sistema.
// columnas: [encabezado, fila => valor, "texto"|"moneda"|"entero"|"fecha"]. datos: lista o función que la trae.
export default function Exportar({ titulo, columnas, datos, filtros = [], totales = [], disabled }) {
  const toast = useToast(); const n = useNegocio();
  const [doc, setDoc] = useState(null);
  const armar = async () => {
    const lista = typeof datos === "function" ? await datos() : datos;
    return lista.map((r) => columnas.map(([, f]) => { const v = f(r); return vacio(v) ? null : typeof v === "string" ? v.slice(0, 500) : v; }));
  };
  useEffect(() => {
    if (!doc) return undefined;
    document.body.classList.add("imprimiendo");
    const fin = () => setDoc(null);
    window.addEventListener("afterprint", fin, { once: true });
    const t = setTimeout(() => window.print(), 250);   // espera a que cargue el logo
    return () => { clearTimeout(t); window.removeEventListener("afterprint", fin); document.body.classList.remove("imprimiendo"); };
  }, [doc]);
  async function pdf() {
    try { setDoc(await armar()); } catch (x) { toast(x.message, "bad"); }
  }
  async function excel() {
    try {
      const filas = await armar();
      await descargar("/admin/exportar/excel", {
        empresa: n?.business_name ?? "Óptica 2020", ruc: n?.ruc || undefined, logo: await logoPng(n?.logoUrl || LOGO_BASE), titulo, filtros, totales: totales.map(([k, v, t]) => [k, v, t ?? "texto"]),
        columnas: columnas.map(([h, , t]) => ({ h, tipo: t ?? "texto" })), filas,
      }, "reporte.xlsx");
      toast("Excel descargado");
    } catch (x) { toast(x.message, "bad"); }
  }
  return (
    <>
      <Button variant="ghost" onClick={pdf} disabled={disabled}><Icon name="print" size={16} />PDF</Button>
      <Button variant="ghost" onClick={excel} disabled={disabled}><Icon name="download" size={16} />Excel</Button>
      {doc && createPortal(<Documento titulo={titulo} filtros={filtros} totales={totales} columnas={columnas} filas={doc} />, document.body)}
    </>
  );
}
