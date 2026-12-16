import { makeLimiter } from "../../../../lib/second-look";
import { BUYER_TYPES, followupEmail, followupHtml } from "../../../../lib/openhouseFollowup";
import { TEAM, cleanCohosts, fromHeader, memberById } from "../../../../lib/openhouseTeam";
import { bearer, verifyToken } from "../../../../lib/openhouseSession";

// "Send all follow-ups" from the /openhouse team panel. Sends the post-open-house follow-up
// emails through Resend, ONLY when a signed-in team member taps the button and confirms.
// Nothing calls this on its own.
//
// The email comes from whoever is signed in (the host):
//   From:     "<Host full name> <host first name>@dynamicduoli.com"
//   Reply-To: host's @therealtyadvisors.com address
//   Cc:       co-hosts' @therealtyadvisors.com addresses (co-host ids stored on each lead)
//   Sign-off: "Thanks, <Host first name>"
// From, Reply-To, Cc and the sign-off are worked out here from the session and known team ids.
//
// Env (Vercel):
//   RESEND_API_KEY             Resend API key (sending access)
//   OPEN_HOUSE_SESSION_SECRET  secret used to sign team session tokens
//   OPEN_HOUSE_PW_LUCAS / OPEN_HOUSE_PW_NICK / OPEN_HOUSE_PW_JEFF / OPEN_HOUSE_PW_ANGELA
//   OPEN_HOUSE_RESEND_API_URL  optional, only for local testing against a mock Resend server
// If RESEND_API_KEY or OPEN_HOUSE_SESSION_SECRET is missing, nothing is sent.
export const dynamic = "force-dynamic";
const MAX_RECIPIENTS = 50;
const allow = makeLimiter(20, 60_000);
const BLOCKED = /74\s+w(est)?\.?\s+hoffman/i; // buyer-side only, never published

const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const setup = () => {
  const key = process.env.RESEND_API_KEY || "";
  const secret = process.env.OPEN_HOUSE_SESSION_SECRET || "";
  return { key, ready: !!(key && secret) };
};
const notSetup = () => Response.json({ ok: false, error: "not_setup", message: "Sending isn't set up yet. Use Open email or Copy email for now." }, { status: 503 });
const needSignin = () => Response.json({ ok: false, error: "signin_required", message: "Please sign in again with your team email." }, { status: 401 });

// Panel asks this when it opens: is sending set up, and is the saved sign-in still good?
export async function GET(req) {
  const s = setup();
  if (!s.ready) return Response.json({ ok: true, configured: false });
  const m = verifyToken(bearer(req), TEAM);
  return Response.json({ ok: true, configured: true, signedIn: !!m, member: m ? { id: m.id, first: m.first, name: m.name } : null });
}

export async function POST(req) {
  const s = setup();
  if (!s.ready) return notSetup();
  if (!allow()) return Response.json({ ok: false, error: "busy", message: "Too many tries. Wait a minute and try again." }, { status: 429 });
  const host = verifyToken(bearer(req), TEAM);
  if (!host) return needSignin();

  let b = {};
  try { b = await req.json(); } catch {}
  const list = Array.isArray(b.recipients) ? b.recipients : null;
  if (!list || !list.length) return Response.json({ ok: false, error: "empty", message: "No one to send to." }, { status: 400 });
  if (list.length > MAX_RECIPIENTS) return Response.json({ ok: false, error: "too_many", message: "Up to " + MAX_RECIPIENTS + " emails per send." }, { status: 400 });

  const endpoint = process.env.OPEN_HOUSE_RESEND_API_URL || "https://api.resend.com/emails";
  const results = [];
  const seen = new Set();

  for (const r of list) {
    const id = clean(r && r.id, 60);
    const email = clean(r && r.email, 160);
    // Structured fields only. Any subject/body/from/cc the client sends is ignored.
    const lead = {
      name: clean(r && r.name, 100),
      ohAddress: clean(r && r.ohAddress, 120),
      ohTown: clean(r && r.ohTown, 80),
      mls: /^\d{1,20}$/.test(String((r && r.mls) || "")) ? String(r.mls) : "",
      buyerTypes: BUYER_TYPES.map(([k]) => k).filter((k) => Array.isArray(r && r.buyerTypes) && r.buyerTypes.includes(k)),
    };
    if (!EMAIL_RE.test(email)) { results.push({ id, ok: false, error: "bad_email", message: "Email address doesn't look right" }); continue; }
    if (!lead.ohAddress || BLOCKED.test(lead.ohAddress)) { results.push({ id, ok: false, error: "bad_address", message: "Missing open house address" }); continue; }
    const key = email.toLowerCase() + "|" + lead.ohAddress.toLowerCase();
    if (seen.has(key)) { results.push({ id, ok: false, error: "duplicate", message: "Same email already in this send" }); continue; }
    seen.add(key);

    const cohosts = cleanCohosts(r && r.cohostIds, host.id).map(memberById);
    const { subject, body } = followupEmail(lead, host.first);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + s.key, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromHeader(host),
          to: [email],
          ...(cohosts.length ? { cc: cohosts.map((c) => c.email) } : {}),
          reply_to: host.email,
          subject,
          text: body,
          html: followupHtml(lead, host.first),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out && out.id) results.push({ id, ok: true, messageId: String(out.id).slice(0, 80), from: fromHeader(host), cc: cohosts.map((c) => c.email) });
      else results.push({ id, ok: false, error: "send_failed", message: clean((out && (out.message || out.error)) || "Send failed (" + res.status + ")", 160) });
    } catch {
      results.push({ id, ok: false, error: "send_failed", message: "Couldn't reach the email service" });
    }
  }
  return Response.json({ ok: true, results, sent: results.filter((x) => x.ok).length, failed: results.filter((x) => !x.ok).length });
}
