import { nube } from "../lib/nube.js";

// Fotos reales de Óptica 20/20 (tomadas de sus videos de TikTok). Solo las que no muestran personas.
// pos = qué parte de la foto se prioriza al recortar.
export const FOTOS_OPTICA = {
  tienda: { src: nube("/img/optica/tienda.webp"), alt: "Entrada de Óptica 20/20 con su letrero", pos: "50% 70%" },
  monturas: { src: nube("/img/optica/monturas.webp"), alt: "Pared de monturas en exhibición", pos: "30% 50%" },
  caja: { src: nube("/img/optica/caja-de-pruebas.webp"), alt: "Caja de lentes de prueba y montura de prueba para el examen visual", pos: "50% 50%" },
};
