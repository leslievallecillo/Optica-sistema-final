import { useId, useMemo, useState } from "react";
import Icon from "./Icon.jsx";

export const plano = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Cuadro de búsqueda con sugerencias: al escribir propone los valores que sí existen.
export function Buscar({ value, onChange, sugerencias = [], placeholder = "Escribe cualquier dato…", label = "Buscar" }) {
  const id = useId();
  const lista = useMemo(() => {
    const t = plano(value).trim();
    if (!t) return [];
    return [...new Set(sugerencias.filter(Boolean).map(String))].filter((s) => plano(s).includes(t) && plano(s) !== t).slice(0, 8);
  }, [value, sugerencias]);
  return (
    <label className="field grow buscar">
      <span className="field__label">{label}</span>
      <span className="buscar__caja">
        <Icon name="search" size={16} />
        <input type="search" maxLength={80} list={id} value={value} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      </span>
      <datalist id={id}>{lista.map((s) => <option key={s} value={s} />)}</datalist>
    </label>
  );
}

// Filtra una lista ya cargada por cualquiera de sus datos. `campos(fila)` devuelve los textos buscables.
export function useFiltro(filas, campos) {
  const [texto, setTexto] = useState("");
  const palabras = plano(texto).split(/\s+/).filter(Boolean);
  const todas = filas ?? [];
  const visibles = palabras.length ? todas.filter((f) => { const t = plano(campos(f).join(" ")); return palabras.every((p) => t.includes(p)); }) : todas;
  return { texto, setTexto, visibles, sugerencias: todas.flatMap(campos) };
}
