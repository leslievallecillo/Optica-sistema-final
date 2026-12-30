import { nube } from "./nube.js";
import { useEffect, useState } from "react";
import { api } from "./api.js";

// Datos del negocio (logo, teléfono, horario…): se piden una vez y se comparten entre componentes.
let cache = null; let promesa = null; const oyentes = new Set();
function cargar() {
  promesa ??= api("/store").then((r) => { cache = r.data; ponerIcono(cache.logoUrl); oyentes.forEach((f) => f(cache)); return cache; }).catch(() => { promesa = null; return null; });
  return promesa;
}
const recargar = () => { cache = null; promesa = null; return cargar(); };
export function refrescarNegocio() {
  try { localStorage.setItem("negocio-cambio", String(Date.now())); } catch { /* sin almacenamiento */ }
  return recargar();
}
// Otras pestañas abiertas (el sitio web, por ejemplo) se actualizan solas.
window.addEventListener("storage", (e) => { if (e.key === "negocio-cambio") recargar(); });
// El icono de la pestaña también es el logo de la óptica.
function ponerIcono(url) {
  const l = document.querySelector('link[rel="icon"]');
  if (!l) return;
  l.removeAttribute("type");
  l.href = url || nube("/img/logo-2020-sm.png");
}
export function useNegocio() {
  const [d, setD] = useState(cache);
  useEffect(() => { oyentes.add(setD); if (!cache) cargar(); return () => oyentes.delete(setD); }, []);
  return d;
}
export const LOGO_BASE = nube("/img/logo-2020.png");
