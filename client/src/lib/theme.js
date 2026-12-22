import { useCallback, useEffect, useState } from "react";

const KEY = "optica-tema";
// Preferencia guardada, o la del dispositivo. Un script en index.html la aplica antes de pintar.
export const temaInicial = () => localStorage.getItem(KEY) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

export function useTheme() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.theme || temaInicial());
  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "dark" ? "#0f0e0b" : "#faf8f3");
  }, [tema]);
  const alternar = useCallback(() => setTema((t) => { const n = t === "dark" ? "light" : "dark"; localStorage.setItem(KEY, n); return n; }), []);
  return [tema, alternar];
}
