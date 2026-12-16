import nodemailer from "nodemailer";
import { makeLimiter } from "../../../../lib/second-look";
import { BUYER_TYPES, followupEmail, followupHtml } from "../../../../lib/openhouseFollowup";
import { TEAM, cleanCohosts, fromHeader, memberById } from "../../../../lib/openhouseTeam";
import { bearer, verifyToken } from "../../../../lib/openhouseSession";

// "Send all follow-ups" from the /openhouse team panel. Sends the post-open-house follow-up
// emails through the host's own Gmail (Google Workspace, smtp.gmail.com:465) using that
// person's Google app password, ONLY when the signed-in host taps the button and confirms.
// Nothing calls this on its own.
//
// The email comes from whoever is signed in (the host):
//   From:    "<Host full name> <host email @therealtyadvisors.com>"
//   Cc:      co-hosts' @therealtyadvisors.com addresses (co-host ids stored on each lead)
//   Sign-off: "Thanks, <Host first name>"
// From, Cc and the sign-off are worked out here from the session and known team ids.
//
// Env (Vercel):
//   OPEN_HOUSE_SESSION_SECRET  secret used to sign team session tokens
//   OPEN_HOUSE_PW_LUCAS / OPEN_HOUSE_PW_NICK / OPEN_HOUSE_PW_JEFF / OPEN_HOUSE_PW_ANGELA  sign-in passwords
//   OPEN_HOUSE_GMAIL_PW_LUCAS / _NICK / _JEFF / _ANGELA  each person's Google app password
//   OPEN_HOUSE_SMTP_HOST / OPEN_HOUSE_SMTP_PORT / OPEN_HOUSE_SMTP_SECURE  optional, only for local testing against a mock SMTP server
// If OPEN_HOUSE_SESSION_SECRET is missing, or the signed-in host has no app password set, nothing is sent.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const MAX_RECIPIENTS = 50;
const DELAY_MS = 600; // pause between messages, well under Gmail's sending limits
const allow = makeLimiter(20, 60_000);
const BLOCKED = /74\s+w(est)?\.?\s+hoffman/i; // buyer-side only, never published

const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Google shows app passwords as "abcd efgh ijkl mnop"; spaces don't matter.
const gmailPw = (m) => String(process.env[m.gmailPwEnv] || "").replace(/\s+/g, "");
const hostReady = (m) => !!(process.env.OPEN_HOUSE_SESSION_SECRET && gmailPw(m));
const notSetupMsg = (m) => "Sending isn't set up for " + m.name + " yet";
const notSetup = (m) => Response.json({ ok: false, error: "not_setup", host: m ? m.name : undefined, message: (m ? notSetupMsg(m) : "Sending isn't set up yet") + ". Use Open email or Copy email for now." }, { status: 503 });
const needSignin = () => Response.json({ ok: false, error: "signin_required", message: "Please sign in again with your team email." }, { status: 401 });

function isAuthError(e) {
  const code = e && e.responseCode;
  const txt = String((e && (e.response || e.message)) || "");
  return (e && e.code === "EAUTH") || code === 535 || code === 534 || /username and password not accepted|invalid login|application-specific password/i.test(txt);
}

function makeTransport(host) {
  const testHost = process.env.OPEN_HOUSE_SMTP_HOST || "";
  return nodemailer.createTransport({
    host: testHost || "smtp.gmail.com",
    port: Number(process.env.OPEN_HOUSE_SMTP_PORT) || 465,
    secure: process.env.OPEN_HOUSE_SMTP_SECURE ? process.env.OPEN_HOUSE_SMTP_SECURE !== "false" : true,
    auth: { user: host.email, pass: gmailPw(host) },
    // self-signed cert only allowed for a local mock SMTP server
    ...(testHost && ["127.0.0.1", "localhost"].includes(testHost) ? { tls: { rejectUnauthorized: false } } : {}),
    pool: true,
    maxConnections: 1, // one connection reused for the whole batch
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}

// Panel asks this when it opens: is sending set up for the signed-in host?
export async function GET(req) {
  if (!process.env.OPEN_HOUSE_SESSION_SECRET) return Response.json({ ok: true, configured: false });
  const m = verifyToken(bearer(req), TEAM);
  if (!m) return Response.json({ ok: true, configured: true, signedIn: false, member: null });
  return Response.json({ ok: true, configured: hostReady(m), signedIn: true, member: { id: m.id, first: m.first, name: m.name }, message: hostReady(m) ? undefined : notSetupMsg(m) });
}

export async function POST(req) {
  if (!process.env.OPEN_HOUSE_SESSION_SECRET) return notSetup(null);
  if (!allow()) return Response.json({ ok: false, error: "busy", message: "Too many tries. Wait a minute and try again." }, { status: 429 });
  const host = verifyToken(bearer(req), TEAM);
  if (!host) return needSignin();
  if (!hostReady(host)) return notSetup(host);

  let b = {};
  try { b = await req.json(); } catch {}
  const list = Array.isArray(b.recipients) ? b.recipients : null;
  if (!list || !list.length) return Response.json({ ok: false, error: "empty", message: "No one to send to." }, { status: 400 });
  if (list.length > MAX_RECIPIENTS) return Response.json({ ok: false, error: "too_many", message: "Up to " + MAX_RECIPIENTS + " emails per send." }, { status: 400 });

  const results = [];
  const seen = new Set();
  const jobs = [];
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
    jobs.push({ id, email, lead, cohosts: cleanCohosts(r && r.cohostIds, host.id).map(memberById) });
  }

  if (jobs.length) {
    const transport = makeTransport(host);
    // No separate login check: the first message logs in on the same pooled connection,
    // and an auth error there marks the whole batch with the clear message.
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      if (i > 0) await sleep(DELAY_MS);
      const { subject, body } = followupEmail(j.lead, host.first);
      try {
        const info = await transport.sendMail({
          from: { name: host.name, address: host.email },
          to: j.email,
          ...(j.cohosts.length ? { cc: j.cohosts.map((c) => c.email) } : {}),
          subject,
          text: body,
          html: followupHtml(j.lead, host.first),
        });
        const rejected = (info.rejected || []).map(String);
        if (rejected.length) results.push({ id: j.id, ok: false, error: "send_failed", message: "Gmail didn't accept " + rejected.join(", ") });
        else results.push({ id: j.id, ok: true, messageId: String(info.messageId || "").slice(0, 120), from: fromHeader(host), cc: j.cohosts.map((c) => c.email) });
      } catch (e) {
        if (isAuthError(e)) {
          results.push({ id: j.id, ok: false, error: "gmail_auth", message: "Gmail rejected the app password for " + host.name });
          for (const rest of jobs.slice(i + 1)) results.push({ id: rest.id, ok: false, error: "gmail_auth", message: "Gmail rejected the app password for " + host.name });
          break;
        }
        results.push({ id: j.id, ok: false, error: "send_failed", message: clean((e && e.response) || "Gmail couldn't send this one", 160) });
      }
    }
    transport.close();
  }
  return Response.json({ ok: true, results, sent: results.filter((x) => x.ok).length, failed: results.filter((x) => !x.ok).length });
}
