import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";

// Carga datos de la API; se cancela al cambiar la ruta o desmontar. `reload()` vuelve a pedirlos.
export function useApi(path) {
  const [state, setState] = useState({ data: null, meta: null, extra: null, error: null, loading: !!path });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) { setState({ data: null, meta: null, extra: null, error: null, loading: false }); return undefined; }
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    let reintento;
    const ok = (json) => setState({ data: json.data, meta: json.meta ?? null, extra: json.related ?? null, error: null, loading: false });
    const falla = (error) => { if (error.name !== "AbortError") setState({ data: null, meta: null, extra: null, error, loading: false }); };
    // Si la API está reiniciando (por ejemplo al guardar un archivo en desarrollo), se reintenta una vez antes de mostrar el error.
    api(path, { signal: ctrl.signal })
      .then(ok)
      .catch((error) => {
        if (error.name === "AbortError" || (error.status && error.status < 500)) return falla(error);
        reintento = setTimeout(() => api(path, { signal: ctrl.signal }).then(ok).catch(falla), 1200);
      });
    return () => { ctrl.abort(); clearTimeout(reintento); };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Óptica 2020` : "Óptica 2020";
  }, [title]);
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
