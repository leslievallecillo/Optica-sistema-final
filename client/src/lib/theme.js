import { useCallback, useEffect, useState } from "react";

const KEY = "optica-tema";
// La tienda abre en claro; el modo oscuro solo si la persona lo elige. public/tema.js lo aplica antes de pintar.
export const temaInicial = () => localStorage.getItem(KEY) || "light";

export function useTheme() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.theme || temaInicial());
  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "dark" ? "#0f0f0d" : "#191916");
  }, [tema]);
  const alternar = useCallback(() => setTema((t) => { const n = t === "dark" ? "light" : "dark"; localStorage.setItem(KEY, n); return n; }), []);
  return [tema, alternar];
}
