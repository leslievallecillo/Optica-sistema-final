import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";

// scrypt (nativo de Node, sin dependencias): formato  scrypt$N$salt$hash
const N = 16384;
export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N });
  return `scrypt$${N}$${salt.toString("base64")}$${hash.toString("base64")}`;
}
export function verifyPassword(password, stored) {
  const [alg, n, salt, hash] = stored.split("$");
  if (alg !== "scrypt") return false;
  const test = scryptSync(password, Buffer.from(salt, "base64"), 64, { N: Number(n) });
  const good = Buffer.from(hash, "base64");
  return good.length === test.length && timingSafeEqual(good, test);
}
export const newToken = () => randomBytes(32).toString("base64url");
export const sha256 = (s) => createHash("sha256").update(s).digest("hex");
export const randomPassword = () => randomBytes(9).toString("base64url");
