import { api } from "../lib/api.js";
import { Button, Field, useToast } from "./ui.jsx";
import { confirmar } from "./Alertas.jsx";

// Las mismas acciones en todos los módulos: un registro activo se edita o se anula; uno anulado se activa.
export function Acciones({ anulado, onEditar, onAnular, onActivar, editar = "Editar" }) {
  if (anulado) return onActivar ? <Button variant="success-soft" onClick={onActivar}>Activar</Button> : null;
  return <>
    {onEditar && <Button variant="ghost" onClick={onEditar}>{editar}</Button>}
    {onAnular && <Button variant="danger-soft" onClick={onAnular}>Anular</Button>}
  </>;
}

// Pregunta (si hace falta), llama al servidor, avisa y recarga.
export function useAccion(recargar) {
  const toast = useToast();
  return async (ruta, { metodo = "POST", cuerpo, pregunta, hecho }) => {
    if (pregunta && !(await confirmar(pregunta))) return false;
    try { await api(ruta, { method: metodo, ...(metodo !== "DELETE" && { body: cuerpo ?? {} }) }); toast(hecho); recargar(); return true; }
    catch (x) { toast(x.message, "bad"); return false; }
  };
}

export const avisoVendido = (que, numero) => que === "anular"
  ? `¿Estás seguro de anular ${numero}? Ya se vendió: también se anulará su venta. Los pagos quedan registrados; si hay que devolver dinero, anula desde la venta.`
  : `¿Estás seguro de editar ${numero}? Ya se vendió: los cambios también modificarán su venta.`;

export function VerAnulados({ value, onChange }) {
  return <Field label="Mostrar"><select value={value ? "1" : ""} onChange={(e) => onChange(e.target.value === "1")}><option value="">Activos</option><option value="1">Anulados</option></select></Field>;
}
