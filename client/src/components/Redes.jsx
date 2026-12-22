import { Icon, waLink } from "./Icons.jsx";

const RED = [["facebook", "Facebook"], ["instagram", "Instagram"], ["tiktok", "TikTok"]];

// Enlaces a las redes de la óptica. Solo se muestran las que se cargaron en Configuración.
export default function Redes({ n }) {
  const lista = RED.filter(([k]) => n?.[k]).map(([k, t]) => ({ k, t, href: n[k] }));
  if (n?.whatsapp) lista.push({ k: "chat", t: "WhatsApp", href: waLink(n.whatsapp) });
  if (!lista.length) return null;
  return (
    <ul className="redes" aria-label="Redes sociales">
      {lista.map((r) => (
        <li key={r.t}><a href={r.href} target="_blank" rel="noopener noreferrer" aria-label={r.t}><Icon name={r.k} size={20} /></a></li>
      ))}
    </ul>
  );
}
