import { useNegocio } from "../lib/store.js";
import { waLink } from "./Icons.jsx";

// Botón flotante: solo aparece si la óptica cargó su WhatsApp en Configuración.
export default function WhatsAppFab() {
  const n = useNegocio();
  if (!n?.whatsapp || n.tienda?.whatsapp.flotante === false) return null;
  return (
    <a className="fab" href={waLink(n.whatsapp, n.tienda?.whatsapp.mensaje || "Hola, quisiera información.")} target="_blank" rel="noopener noreferrer" aria-label="Escribir por WhatsApp">
      <span className="fab__ico">
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5a9.4 9.4 0 0 0-8.1 14.2L2.6 21.5l4.9-1.3A9.4 9.4 0 1 0 12 2.5zm0 1.7a7.7 7.7 0 1 1-4 14.3l-.3-.2-2.9.8.8-2.8-.2-.3A7.7 7.7 0 0 1 12 4.2zm-3 3.4c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.9 4.5 4 2.2.9 2.7.7 3.2.7s1.6-.7 1.8-1.3c.2-.6.2-1.2.2-1.3-.1-.1-.2-.2-.5-.3l-1.7-.8c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.8-.4-2-.9-3-2.5-.1-.2 0-.3.1-.4l.4-.5.3-.4c.1-.2 0-.3 0-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4z" /></svg>
      </span>
      <span className="fab__txt"><small>¿Dudas?</small><strong>Escríbenos</strong></span>
    </a>
  );
}
