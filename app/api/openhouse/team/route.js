import { TEAM, TEAM_PUBLIC, memberByEmail, memberById } from "../../../../lib/openhouseTeam";
import { SESSION_DAYS, bearer, issueToken, memberPassword, safeEqual, signinConfigured, verifyToken } from "../../../../lib/openhouseSession";

// Team sign-in for /openhouse. POST { email, password } -> { token, member }.
// GET with the bearer token -> { configured, signedIn, member }.
// Passwords: OPEN_HOUSE_PW_LUCAS / _NICK / _JEFF / _ANGELA. Tokens signed with OPEN_HOUSE_SESSION_SECRET.
export const dynamic = "force-dynamic";

// Basic lockout: 5 failed tries for one team email within 15 minutes locks that email for
// 15 minutes. Kept in memory per server instance (best effort on serverless), plus a
// per-instance cap on all sign-in attempts.
const WINDOW = 15 * 60_000;
const MAX_FAILS = 5;
const fails = new Map(); // team id -> [timestamps]
const attempts = [];
function tooMany() {
  const now = Date.now();
  while (attempts.length && now - attempts[0] > 60_000) attempts.shift();
  if (attempts.length >= 30) return true;
  attempts.push(now);
  return false;
}
function locked(id) {
  const now = Date.now();
  const list = (fails.get(id) || []).filter((t) => now - t < WINDOW);
  fails.set(id, list);
  return list.length >= MAX_FAILS;
}
function noteFail(id) { fails.set(id, [...(fails.get(id) || []), Date.now()]); }

export async function GET(req) {
  if (!signinConfigured(TEAM)) return Response.json({ ok: true, configured: false, team: TEAM_PUBLIC });
  const m = verifyToken(bearer(req), TEAM);
  return Response.json({ ok: true, configured: true, signedIn: !!m, member: m ? { id: m.id, first: m.first, name: m.name, email: m.email } : null });
}

export async function POST(req) {
  if (!signinConfigured(TEAM)) return Response.json({ ok: false, error: "not_setup", message: "Team sign-in isn't set up yet." }, { status: 503 });
  if (tooMany()) return Response.json({ ok: false, error: "busy", message: "Too many tries. Wait a minute and try again." }, { status: 429 });
  let b = {};
  try { b = await req.json(); } catch {}
  const m = memberByEmail(b.email);
  const pw = typeof b.password === "string" ? b.password : "";
  const lockId = m ? m.id : "unknown";
  if (locked(lockId)) return Response.json({ ok: false, error: "locked", message: "Too many wrong tries. Wait 15 minutes and try again." }, { status: 429 });
  const expected = m ? memberPassword(m) : "";
  // Always run the compare so timing doesn't reveal which emails exist.
  const ok = safeEqual(pw, expected || "\u0000no-password-set") && !!m && !!expected && !!pw;
  if (!ok) {
    noteFail(lockId);
    const left = MAX_FAILS - (fails.get(lockId) || []).length;
    return Response.json({ ok: false, error: "bad_login", message: left <= 0 ? "Too many wrong tries. Wait 15 minutes and try again." : "That email or password isn't right." }, { status: 401 });
  }
  fails.delete(m.id);
  const { token, exp } = issueToken(m.id);
  return Response.json({ ok: true, token, exp, days: SESSION_DAYS, member: { id: m.id, first: m.first, name: m.name, email: m.email } });
}
