export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const enCurso = new Map();   // operaciones que modifican datos y aún no respondieron
export const EVENTO_OCUPADO = "optica:ocupado";
const avisar = () => window.dispatchEvent(new CustomEvent(EVENTO_OCUPADO, { detail: enCurso.size }));

// Una operación idéntica que ya está en camino no se vuelve a enviar: se devuelve la misma respuesta.
export function api(path, opciones = {}) {
  const { method = "GET", body, form } = opciones;
  if (method === "GET") return pedir(path, opciones);
  const clave = form ?? `${method} ${path} ${JSON.stringify(body ?? null)}`;
  if (!enCurso.has(clave)) {
    enCurso.set(clave, pedir(path, opciones).finally(() => { enCurso.delete(clave); avisar(); }));
    avisar();
  }
  return enCurso.get(clave);
}

async function pedir(path, { method = "GET", body, signal, form, latido = false } = {}) {
  let res;
  const headers = {};
  if (method !== "GET") headers["X-Requested-With"] = "optica";   // defensa CSRF (la exige el servidor)
  if (body) headers["Content-Type"] = "application/json";
  if (latido) headers["X-Latido"] = "1";   // comprobación de sesión que no cuenta como actividad
  try {
    res = await fetch(`/api${path}`, { method, signal, headers, credentials: "same-origin", body: form ?? (body ? JSON.stringify(body) : undefined) });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && (path.startsWith("/admin") || latido)) window.dispatchEvent(new CustomEvent("optica:sesion-expirada", { detail: json?.error?.message }));
    const det = json?.error?.details;
    const msg = Array.isArray(det) && det.length && json?.error?.message === "Datos inválidos" ? det.map((d) => d.message).join(". ") : json?.error?.message;
    throw new ApiError(msg ?? "Algo salió mal", res.status, det);
  }
  return json;
}

// Descarga un archivo generado por el servidor (por ejemplo un .xlsx).
export async function descargar(path, body, nombreBase) {
  let res;
  try {
    res = await fetch(`/api${path}`, { method: "POST", credentials: "same-origin", headers: { "X-Requested-With": "optica", "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch { throw new ApiError("No pudimos conectar con el servidor.", 0); }
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new ApiError(j?.error?.message ?? "No se pudo generar el archivo", res.status, j?.error?.details); }
  const nombre = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? nombreBase;
  const a = document.createElement("a"); a.href = URL.createObjectURL(await res.blob()); a.download = nombre; a.click(); URL.revokeObjectURL(a.href);
}
