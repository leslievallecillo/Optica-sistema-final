// Comprueba el comprobante de identidad ("credential") que entrega el botón oficial de Google.
import { createPublicKey, verify } from "node:crypto";

const CERTS = "https://www.googleapis.com/oauth2/v3/certs";
let claves = [], vence = 0;

async function clave(kid) {
  if (Date.now() > vence || !claves.some((k) => k.kid === kid)) {
    const r = await fetch(CERTS);
    if (!r.ok) throw new Error("Google no respondió");
    claves = (await r.json()).keys; vence = Date.now() + 60 * 60_000;
  }
  return claves.find((k) => k.kid === kid);
}

// Devuelve los datos del usuario, o null si el comprobante no es válido para esta aplicación.
export async function verificarGoogle(token, clientId) {
  try {
    const [h, p, firma] = token.split(".");
    const leer = (s) => JSON.parse(Buffer.from(s, "base64url"));
    const cab = leer(h), d = leer(p);
    if (cab.alg !== "RS256") return null;
    const k = await clave(cab.kid);
    if (!k || !verify("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: k, format: "jwk" }), Buffer.from(firma, "base64url"))) return null;
    if (d.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(d.iss)) return null;
    if (!(d.exp * 1000 > Date.now()) || d.email_verified !== true || !d.email) return null;
    return d;
  } catch { return null; }
}
