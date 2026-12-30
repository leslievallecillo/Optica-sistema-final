import { test } from "node:test";
import assert from "node:assert/strict";
import { revisarCedula, revisarTelefono } from "../src/utils/validar.js";
import { turnosDelDia } from "../src/utils/fechas.js";
import { hashPassword, verifyPassword } from "../src/utils/password.js";
import { normalizar, likePattern } from "../src/utils/text.js";

const cedula = (base) => base + "ABCDEFGHJKLMNPQRSTUVWXY"[Number(BigInt(base) % 23n)];

test("cédula: acepta la letra correcta y rechaza las demás", () => {
  const ok = cedula("0010101900001");
  assert.equal(revisarCedula(ok).ok, true);
  assert.equal(revisarCedula(ok.slice(0, 13) + (ok[13] === "A" ? "B" : "A")).ok, false);
  assert.equal(revisarCedula(cedula("0013113900001")).ok, false);   // mes 13
  assert.equal(revisarCedula("123").ok, false);
});
test("teléfono de Nicaragua", () => {
  assert.equal(revisarTelefono("+505 8877 6655").valor, "8877-6655");
  for (const malo of ["1234-5678", "8888-8888", "887", "88a7-6655"]) assert.equal(revisarTelefono(malo).ok, false, malo);
});
test("turnos según el día", () => {
  assert.equal(turnosDelDia("2027-01-03").length, 0);    // domingo
  assert.equal(turnosDelDia("2027-01-04").length, 18);   // lunes
  assert.equal(turnosDelDia("2027-01-02").length, 12);   // sábado
});
test("contraseñas y búsqueda", () => {
  const h = hashPassword("Clave-Larga-1");
  assert.equal(verifyPassword("Clave-Larga-1", h), true);
  assert.equal(verifyPassword("otra", h), false);
  assert.equal(normalizar("  Óscar  Peña "), "oscar pena");
  assert.equal(likePattern("50%"), "%50\\%%");
});
