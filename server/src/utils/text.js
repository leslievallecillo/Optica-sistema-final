// Normaliza texto para búsquedas: minúsculas, sin tildes, espacios simples.
export const normalizar = (...partes) =>
  partes.filter(Boolean).join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const likePattern = (q) => `%${normalizar(q).replace(/[%_\\]/g, "\\$&")}%`;
