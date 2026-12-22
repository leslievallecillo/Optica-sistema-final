import { useEffect, useState } from "react";
import { api } from "./api.js";

// Datos del negocio (logo, teléfono, horario…): se piden una vez y se comparten entre componentes.
let cache = null; let promesa = null; const oyentes = new Set();
function cargar() {
  promesa ??= api("/store").then((r) => { cache = r.data; oyentes.forEach((f) => f(cache)); return cache; }).catch(() => { promesa = null; return null; });
  return promesa;
}
export function refrescarNegocio() { cache = null; promesa = null; return cargar(); }
export function useNegocio() {
  const [d, setD] = useState(cache);
  useEffect(() => { oyentes.add(setD); if (!cache) cargar(); return () => oyentes.delete(setD); }, []);
  return d;
}
export const LOGO_BASE = "/img/logo-2020.png";
