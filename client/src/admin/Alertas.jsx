import { useEffect, useRef, useState } from "react";
import "./alertas.css";

// Alertas animadas del sistema: resultado de cada acción y confirmación antes de las delicadas.
let abrir = null;
export const alerta = (a) => abrir?.(a);
export const confirmar = (texto) => (abrir ? new Promise((resolver) => abrir({ tipo: "pregunta", texto, resolver })) : Promise.resolve(window.confirm(texto)));

// El título y el icono salen del mensaje, para que cada acción se reconozca de un vistazo.
const EXITOS = [
  [/anulad|cancelad/i, "Anulado", "anular"], [/eliminad|dado de baja|desactivad|borrad/i, "Eliminado", "borrar"],
  [/enviad/i, "Enviado", "ok"], [/actualizad/i, "Actualizado", "ok"], [/registrad|guardad|cread/i, "Guardado", "ok"],
  [/cerrad/i, "Cerrado", "ok"], [/reactivad|reabiert|restaurad/i, "Restaurado", "ok"], [/descargad/i, "Descargado", "ok"],
];
export function alertaDe(texto, tono) {
  if (tono === "bad") return { tipo: "error", titulo: "No se pudo completar", texto };
  const [, titulo, tipo] = EXITOS.find(([re]) => re.test(texto)) ?? [null, "Listo", "ok"];
  return { tipo, titulo, texto, fija: /vuelto/i.test(texto) };   // el vuelto se queda hasta que lo lean
}

const PREGUNTAS = [
  [/enviar/i, "¿Enviar?", "Sí, enviar"],
  [/anular/i, "¿Anular?", "Sí, anular"], [/eliminar/i, "¿Eliminar?", "Sí, eliminar"], [/dar de baja/i, "¿Dar de baja?", "Sí, dar de baja"],
  [/desactivar/i, "¿Desactivar?", "Sí, desactivar"], [/cerrar la sesión/i, "¿Cerrar la sesión?", "Sí, cerrar"], [/cancelar/i, "¿Cancelar?", "Sí, cancelar"],
  [/entregar/i, "¿Entregar?", "Sí, entregar"], [/reabrir/i, "¿Reabrir?", "Sí, reabrir"], [/volver/i, "¿Restaurar?", "Sí, restaurar"],
];

const TRAZOS = {
  ok: ["M20 34l8 8 17-18"],
  error: ["M22 22l20 20", "M42 22L22 42"],
  anular: ["M20 44l24-24", "M32 49a17 17 0 1 0 0-34 17 17 0 0 0 0 34z"],
  borrar: ["M19 23h26", "M27 23v-5h10v5", "M23 23l2 23h14l2-23", "M29 30v9", "M35 30v9"],
  info: ["M24 32h16"],
  pregunta: ["M25 25a7 7 0 1 1 10 6c-2 1-3 3-3 5", "M32 45h.01"],
};

export function Alertas() {
  const [a, setA] = useState(null);
  const ref = useRef(null);
  const actual = useRef(null);
  useEffect(() => {
    abrir = (nueva) => {
      actual.current?.resolver?.(false);   // una pregunta reemplazada cuenta como «no»
      actual.current = { ...nueva, key: Math.random() };
      setA(actual.current);
    };
    return () => { abrir = null; };
  }, []);
  const cerrar = (respuesta = false) => { actual.current?.resolver?.(respuesta); actual.current = null; setA(null); };
  const breve = a && a.tipo !== "pregunta" && a.tipo !== "error" && !a.fija;
  useEffect(() => {
    const d = ref.current;
    if (!a) { if (d?.open) d.close(); return undefined; }
    if (d.open) d.close();
    d.showModal();   // siempre por encima de cualquier ventana ya abierta
    d.querySelector("[data-foco]")?.focus();
    if (!breve) return undefined;
    const t = setTimeout(() => cerrar(), 2200);
    return () => clearTimeout(t);
  }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  const [, pregunta, si] = a?.tipo === "pregunta" ? (PREGUNTAS.find(([re]) => re.test(a.texto)) ?? [null, "¿Continuar?", "Sí, continuar"]) : [];
  const delicada = a?.tipo === "pregunta" && !/entregar|reabrir|enviar/i.test(a.texto);
  return (
    <dialog ref={ref} className="alerta-pop" role="alertdialog" aria-labelledby="alerta-t" aria-describedby="alerta-x"
      onCancel={(e) => { e.preventDefault(); cerrar(); }} onClick={(e) => e.target === ref.current && a?.tipo !== "pregunta" && cerrar()}>
      {a && (
        <div className={`alerta-pop__caja alerta-pop--${a.tipo}`} key={a.key}>
          <svg className="alerta-pop__ico" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="29" pathLength="1" />
            {TRAZOS[a.tipo].map((d) => <path key={d} d={d} pathLength="1" />)}
          </svg>
          <h2 id="alerta-t">{a.titulo ?? pregunta}</h2>
          <p id="alerta-x">{a.texto}</p>
          {a.tipo === "pregunta" ? (
            <div className="alerta-pop__botones">
              <button type="button" className="alerta-pop__no" data-foco onClick={() => cerrar(false)}>No, volver</button>
              <button type="button" className={`alerta-pop__si ${delicada ? "alerta-pop__si--rojo" : ""}`} onClick={() => cerrar(true)}>{si}</button>
            </div>
          ) : <div className="alerta-pop__botones"><button type="button" className="alerta-pop__si" data-foco onClick={() => cerrar()}>Entendido</button></div>}
          {breve && <i className="alerta-pop__tiempo" aria-hidden="true" />}
        </div>
      )}
    </dialog>
  );
}
