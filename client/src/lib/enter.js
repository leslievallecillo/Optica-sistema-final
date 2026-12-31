// Enter pasa al siguiente campo en todo el sitio; en el último, envía el formulario como siempre.
// Shift + Enter regresa. En los cuadros de texto largos Enter sigue haciendo un salto de línea.
const CAMPOS = "input:not([type=hidden]):not([type=file]):not([type=button]):not([type=submit]):not([type=reset]), select, textarea";
const visible = (el) => !el.disabled && !el.readOnly && el.tabIndex !== -1 && el.getClientRects().length > 0;

function alPulsar(e) {
  if (e.key !== "Enter" || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target;
  if (!el.matches?.("input, select") || !el.matches(CAMPOS)) return;
  const zona = el.closest("[data-enter], form, dialog, .toolbar, .form-a, main");
  if (!zona) return;
  // Un grupo de opciones (radio) cuenta como un solo campo.
  const campos = [...zona.querySelectorAll(CAMPOS)].filter((c) => visible(c) && (c === el || c.type !== "radio" || c.name !== el.name));
  const destino = campos[campos.indexOf(el) + (e.shiftKey ? -1 : 1)];
  if (el.type === "password" && destino?.type === "checkbox" && el.form && !e.shiftKey) return;   // al iniciar sesión, Enter en la contraseña entra
  if (destino) {
    e.preventDefault();
    destino.focus();
    if (destino.tagName === "INPUT") destino.select?.();
    return;
  }
  if (e.shiftKey) { e.preventDefault(); return; }
  if (el.form) return;   // último campo de un formulario: se envía
  const boton = zona.querySelector(".abtn--primary:not(:disabled), .abtn--success:not(:disabled)");
  if (boton) { e.preventDefault(); boton.focus(); }
}

export default function activarEnter() {
  document.addEventListener("keydown", alPulsar);
}
