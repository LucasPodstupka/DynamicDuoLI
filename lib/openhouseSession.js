import crypto from "node:crypto";

// Server-only helpers for the /openhouse team sign-in. Signed session tokens:
//   base64url({ v: 1, sub: <team id>, iat, exp }) + "." + base64url(HMAC-SHA256)
// signed with OPEN_HOUSE_SESSION_SECRET. The token is saved on the iPad and sent as
// "Authorization: Bearer <token>" to the send route.

export const SESSION_DAYS = 30;
const b64u = (buf) => Buffer.from(buf).toString("base64url");

export const sessionSecret = () => process.env.OPEN_HOUSE_SESSION_SECRET || "";
export const memberPassword = (m) => (m && process.env[m.pwEnv]) || "";

// Sign-in is set up when the secret exists and at least one team password is set.
export function signinConfigured(team) {
  return !!sessionSecret() && team.some((m) => !!memberPassword(m));
}

const sign = (data) => crypto.createHmac("sha256", sessionSecret()).update(data).digest();

export function safeEqual(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

export function issueToken(memberId) {
  const now = Math.floor(Date.now() / 1000);
  const body = b64u(JSON.stringify({ v: 1, sub: memberId, iat: now, exp: now + SESSION_DAYS * 86400 }));
  return { token: body + "." + b64u(sign(body)), exp: now + SESSION_DAYS * 86400 };
}

export function verifyToken(token, team) {
  if (!sessionSecret() || typeof token !== "string" || token.length > 600) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  let given;
  try { given = Buffer.from(sig, "base64url"); } catch { return null; }
  const want = sign(body);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!p || p.v !== 1 || typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
  return team.find((m) => m.id === p.sub) || null;
}

export function bearer(req) {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}
