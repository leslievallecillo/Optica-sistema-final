import { useSyncExternalStore } from "react";

// Carrito del catálogo público: vive en el navegador (localStorage) y se envía por WhatsApp. No guarda datos personales.
const KEY = "optica_carrito_v1";
const MAX_LINEAS = 30;
const MAX_CANT = 20;
let items = leer();
let abierto = false;
let aviso = null; // último producto agregado, para confirmarlo en pantalla
const oyentes = new Set();

function leer() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(l) ? l.filter((x) => x && typeof x.slug === "string" && Number.isInteger(x.qty) && x.qty > 0).slice(0, MAX_LINEAS) : [];
  } catch { return []; }
}
function emitir() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* sin almacenamiento: el carrito dura mientras la página esté abierta */ }
  snap = { items, abierto, aviso, cuenta: items.reduce((s, i) => s + i.qty, 0) };
  oyentes.forEach((f) => f());
}
let snap = { items, abierto, aviso, cuenta: items.reduce((s, i) => s + i.qty, 0) };

export const cart = {
  agregar(p, qty = 1) {
    const cant = Math.min(MAX_CANT, Math.max(1, Math.floor(qty)));
    const ya = items.find((i) => i.slug === p.slug);
    if (ya) items = items.map((i) => (i === ya ? { ...i, qty: Math.min(MAX_CANT, i.qty + cant), price: p.price ?? i.price } : i));
    else if (items.length < MAX_LINEAS) items = [...items, { slug: p.slug, name: p.name, price: p.price ?? null, imageUrl: p.imageUrl ?? null, qty: cant }];
    else return;
    aviso = { id: Date.now(), name: p.name, imageUrl: p.imageUrl ?? null };
    emitir();
  },
  cambiar(slug, qty) {
    items = qty < 1 ? items.filter((i) => i.slug !== slug) : items.map((i) => (i.slug === slug ? { ...i, qty: Math.min(MAX_CANT, Math.floor(qty)) } : i));
    emitir();
  },
  quitar(slug) { items = items.filter((i) => i.slug !== slug); emitir(); },
  vaciar() { items = []; emitir(); },
  abrir(v = true) { abierto = v; if (v) aviso = null; emitir(); },
  cerrarAviso() { aviso = null; emitir(); },
};
export const useCart = () => useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => snap);
export const MAX_POR_PRODUCTO = MAX_CANT;
