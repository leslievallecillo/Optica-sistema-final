import { api } from "../lib/api.js";
import { confirmar } from "./Alertas.jsx";
import { Button, useToast } from "./ui.jsx";

// Envía al correo del cliente el mismo aviso que se manda por WhatsApp. Siempre pregunta antes.
export default function BotonCorreo({ de, id, asunto, mensaje, cliente, children = "Enviar por correo" }) {
  const toast = useToast();
  async function enviar() {
    if (!(await confirmar(`¿Enviar este aviso al correo de ${cliente}?`))) return;
    try {
      const r = await api("/admin/correos", { method: "POST", body: { de, id, asunto, mensaje } });
      toast(`Correo enviado a ${r.data.correo}`);
    } catch (x) { toast(x.message, "bad"); }
  }
  return <Button variant="ghost" onClick={enviar}>{children}</Button>;
}
