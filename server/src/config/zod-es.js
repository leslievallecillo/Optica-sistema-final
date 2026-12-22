// Mensajes de validación en español para todo el servidor (Zod 4).
import { z } from "zod";

const TIPO = { string: "texto", number: "número", boolean: "sí o no", array: "lista", object: "objeto", date: "fecha", integer: "número entero" };

z.config({
  customError: (iss) => {
    switch (iss.code) {
      case "invalid_type":
        if (iss.input === undefined || iss.input === null) return "Este campo es obligatorio";
        if (iss.expected === "number" && Number.isNaN(iss.input)) return "Escriba un número válido";
        return `Valor no válido, se esperaba ${TIPO[iss.expected] ?? iss.expected}`;
      case "too_small":
        if (iss.origin === "string") return iss.minimum === 1 ? "Este campo es obligatorio" : `Escriba al menos ${iss.minimum} caracteres`;
        if (iss.origin === "array") return `Elija al menos ${iss.minimum}`;
        return `El valor mínimo es ${iss.minimum}`;
      case "too_big":
        if (iss.origin === "string") return `Máximo ${iss.maximum} caracteres`;
        if (iss.origin === "array") return `Máximo ${iss.maximum} elementos`;
        return `El valor máximo es ${iss.maximum}`;
      case "invalid_format":
        return iss.format === "email" ? "Correo no válido" : "Formato no válido";
      case "invalid_value":
        return "Opción no válida";
      case "unrecognized_keys":
        return "Hay campos que no se reconocen";
      default:
        return undefined;   // deja el mensaje propio (.refine, message:) o el de Zod
    }
  },
});
