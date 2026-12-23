import { useSyncExternalStore } from "react";

// Favoritos: se guardan solo en este navegador, sin datos personales.
const KEY = "optica_favoritos_v1";
const oyentes = new Set();
const leer = () => {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(l) ? l.filter((x) => x && typeof x.slug === "string").slice(0, 60) : [];
  } catch { return []; }
};
let lista = leer();

export function alternarFavorito(p) {
  const { slug, name, price, imageUrl, category, inStock } = p;
  lista = lista.some((x) => x.slug === slug) ? lista.filter((x) => x.slug !== slug) : [{ slug, name, price, imageUrl, category, inStock }, ...lista].slice(0, 60);
  try { localStorage.setItem(KEY, JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
  oyentes.forEach((f) => f());
}
export const useFavoritos = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => lista);
