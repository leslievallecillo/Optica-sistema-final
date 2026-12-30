import { nube } from "../lib/nube.js";
import { LOGO_BASE, useNegocio } from "../lib/store.js";

// El logo que la óptica sube en Configuración; mientras no suba uno, el de Óptica 2020.
export default function Logo({ size = 44, className = "", priority }) {
  const n = useNegocio();
  return <img className={`${className} ${n?.logoUrl ? "logo--propio" : "logo--base"}`} src={n?.logoUrl || (size <= 80 ? nube("/img/logo-2020-sm.png") : LOGO_BASE)} width={size} height={size} alt="" style={{ objectFit: "contain" }} fetchPriority={priority ? "high" : undefined} />;
}
