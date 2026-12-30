// Cantidad en letras para facturas y recibos: 1345.5 → "Un mil trescientos cuarenta y cinco córdobas con cincuenta centavos".
const U = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiún", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const D = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const C = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function grupo(n) {
  if (n === 100) return "cien";
  const resto = n % 100;
  const dec = resto < 30 ? U[resto] : D[Math.floor(resto / 10)] + (resto % 10 ? ` y ${U[resto % 10]}` : "");
  return [C[Math.floor(n / 100)], dec].filter(Boolean).join(" ");
}

function entero(n) {
  if (n === 0) return "cero";
  const millones = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), resto = n % 1000;
  return [
    millones ? (millones === 1 ? "un millón" : `${entero(millones)} millones`) : "",
    miles ? (miles === 1 ? "un mil" : `${grupo(miles)} mil`) : "",
    resto ? grupo(resto) : "",
  ].filter(Boolean).join(" ");
}

export function enLetras(monto) {
  const centavos = Math.round(Number(monto) * 100);
  const n = Math.floor(centavos / 100);
  const texto = `${entero(n)}${n && n % 1e6 === 0 ? " de" : ""} ${n === 1 ? "córdoba" : "córdobas"}${centavos % 100 ? ` con ${entero(centavos % 100)} ${centavos % 100 === 1 ? "centavo" : "centavos"}` : ""}`;
  return texto[0].toUpperCase() + texto.slice(1);
}
