import nodemailer from "nodemailer";
import { makeLimiter } from "../../../../lib/second-look";
import { BUYER_TYPES } from "../../../../lib/openhouseFollowup";
import { TEAM, cleanCohosts, fromHeader, memberById } from "../../../../lib/openhouseTeam";
import { bearer, verifyToken, signinConfigured } from "../../../../lib/openhouseSession";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../../../lib/web3forms";
import { isDate, isTime, summaryCsv, summaryEmail } from "../../../../lib/openhouseSummary";

// End-of-open-house summary: ONE email listing everyone who signed in, sent to the team (never to
// visitors). The iPad calls this after the open house end time passes (or when the team taps
// "End open house now"), and remembers that it was sent so it doesn't send twice.
//
// Who gets it:
//   - Team sign-in + the host has a Gmail app password: through the host's Gmail,
//       From: host, To: host, Cc: co-hosts (@therealtyadvisors.com).
//   - Otherwise (Gmail not set up for the host, or PIN fallback with no team sign-in):
//       through Web3Forms to the same team inbox the site's lead forms use, cc the team list.
//
// Checks: a Bearer token, if sent, must be a valid team session. Without a token the request is
// PIN-fallback mode (the team PIN lives only on the iPad, so it can't be checked here) and always
// goes through Web3Forms to the team inbox. Rate limited; rows capped; 74 W Hoffman blocked.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const MAX_ROWS = 200;
const allow = makeLimiter(12, 60_000);
const BLOCKED = /74\s+w(est)?\.?\s+hoffman/i; // buyer-side only, never published

const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const gmailPw = (m) => String(process.env[m.gmailPwEnv] || "").replace(/\s+/g, "");

// Best-effort duplicate guard per server instance: the same open house session is only emailed once.
const sentSessions = globalThis.__ddliOhSummarySent || (globalThis.__ddliOhSummarySent = new Map());

function makeTransport(host) {
  const testHost = process.env.OPEN_HOUSE_SMTP_HOST || "";
  return nodemailer.createTransport({
    host: testHost || "smtp.gmail.com",
    port: Number(process.env.OPEN_HOUSE_SMTP_PORT) || 465,
    secure: process.env.OPEN_HOUSE_SMTP_SECURE ? process.env.OPEN_HOUSE_SMTP_SECURE !== "false" : true,
    auth: { user: host.email, pass: gmailPw(host) },
    ...(testHost && ["127.0.0.1", "localhost"].includes(testHost) ? { tls: { rejectUnauthorized: false } } : {}),
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}

async function sendWeb3Forms(mail, s, rows, cohostList) {
  const testUrl = process.env.OPEN_HOUSE_WEB3FORMS_URL || "";
  const url = testUrl && /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(testUrl) ? testUrl : "https://api.web3forms.com/submit";
  if (!WEB3FORMS_KEY) return { ok: false, message: "The team email form isn't set up" };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      access_key: WEB3FORMS_KEY,
      subject: mail.subject,
      from_name: "DynamicDuoLI Open House",
      ...(TEAM_EMAILS.length ? { cc: TEAM_EMAILS.join(",") } : {}),
      botcheck: false,
      "Lead Type": "Open House Summary",
      "Open House Address": s.address,
      "Open House Town": s.town,
      "MLS #": s.mls,
      "Sign-ins": String(s.total),
      ...(cohostList.length ? { "Co-hosts": cohostList.join(", ") } : {}),
      message: mail.text + (rows.length ? "\n\nCSV:\n" + summaryCsv(rows).replace(/^\uFEFF/, "") : ""),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const out = await res.json().catch(() => ({}));
  return out.success ? { ok: true } : { ok: false, message: clean(out.message || "The team email form didn't accept it", 160) };
}

export async function POST(req) {
  if (!allow()) return Response.json({ ok: false, error: "busy", message: "Too many tries. Retrying later." }, { status: 429 });
  const tok = bearer(req);
  let host = null;
  if (tok) {
    host = signinConfigured(TEAM) ? verifyToken(tok, TEAM) : null;
    if (!host) return Response.json({ ok: false, error: "signin_required", message: "Team sign-in expired. Sign in again in the team panel." }, { status: 401 });
  }

  let b = {};
  try { b = await req.json(); } catch {}
  const sessionId = clean(b.sessionId, 80);
  const address = clean(b.ohAddress, 120);
  const town = clean(b.ohTown, 80);
  if (!sessionId || !address) return Response.json({ ok: false, error: "fields", message: "Missing open house session or address" }, { status: 400 });
  if (BLOCKED.test(address) || BLOCKED.test(town)) return Response.json({ ok: false, error: "blocked", message: "This address can't be emailed" }, { status: 400 });

  const list = Array.isArray(b.rows) ? b.rows : [];
  const all = list.map((r) => {
    const agent = r && r.agent === "Yes";
    return {
      at: clean(r && r.at, 40),
      name: clean(r && r.name, 100),
      currentStreet: clean(r && (r.currentStreet != null ? r.currentStreet : r.currentAddress), 160),
      currentTown: clean(r && r.currentTown, 80),
      phone: clean(r && r.phone, 40),
      email: clean(r && r.email, 160),
      ownRent: ["Own", "Rent"].includes(r && r.ownRent) ? r.ownRent : "",
      agent: agent ? "Yes" : "No",
      agentInfo: agent ? [clean(r.agentName, 100), clean(r.agentContact, 160)].filter(Boolean).join(" · ") : "",
      buyerType: BUYER_TYPES.filter(([k]) => Array.isArray(r && r.buyerTypes) && r.buyerTypes.includes(k)).map(([, l]) => l).join(", "),
      ohAddress: clean(r && r.ohAddress, 120),
    };
  }).filter((r) => r.name && !BLOCKED.test(r.ohAddress));
  const rows = all.slice(0, MAX_ROWS);
  const cohostIds = cleanCohosts(b.cohostIds, host ? host.id : "");
  const cohosts = cohostIds.map(memberById).filter(Boolean);
  const endedAt = clean(b.endedAt, 40);
  const s = {
    address, town,
    mls: /^\d{1,20}$/.test(String(b.mls || "")) ? String(b.mls) : "",
    date: isDate(b.ohDate) ? b.ohDate : "",
    start: isTime(b.startTime) ? b.startTime : "",
    end: isTime(b.endTime) ? b.endTime : "",
    hostName: host ? host.name : "",
    cohostNames: cohosts.map((c) => c.name),
    endedEarly: !!b.endedEarly,
    endedAt: endedAt && !Number.isNaN(Date.parse(endedAt)) ? endedAt : "",
    total: all.length,
  };
  const mail = summaryEmail(s, rows, !!(host && gmailPw(host)));

  const prev = sentSessions.get(sessionId);
  if (prev && Date.now() - prev.at < 3 * 86400_000) return Response.json({ ok: true, alreadySent: true, ...prev.info });

  if (host && gmailPw(host)) {
    const transport = makeTransport(host);
    try {
      const info = await transport.sendMail({
        from: { name: host.name, address: host.email },
        to: host.email,
        ...(cohosts.length ? { cc: cohosts.map((c) => c.email) } : {}),
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        ...(rows.length ? { attachments: [{ filename: "open-house-signins-" + (s.date || "list") + ".csv", content: summaryCsv(rows), contentType: "text/csv" }] } : {}),
      });
      const rejected = (info.rejected || []).map(String);
      if (rejected.length) return Response.json({ ok: false, error: "send_failed", message: "Gmail didn't accept " + rejected.join(", ") }, { status: 502 });
      const out = { via: "gmail", to: host.email, cc: cohosts.map((c) => c.email), from: fromHeader(host) };
      sentSessions.set(sessionId, { at: Date.now(), info: out });
      return Response.json({ ok: true, ...out });
    } catch (e) {
      const txt = String((e && (e.response || e.message)) || "");
      const auth = (e && e.code === "EAUTH") || /username and password not accepted|invalid login/i.test(txt);
      return Response.json({ ok: false, error: auth ? "gmail_auth" : "send_failed", message: auth ? "Gmail rejected the app password for " + host.name : "Gmail couldn't send the summary" }, { status: 502 });
    } finally {
      transport.close();
    }
  }

  try {
    const r = await sendWeb3Forms(mail, s, rows, cohosts.map((c) => c.name));
    if (!r.ok) return Response.json({ ok: false, error: "send_failed", message: r.message }, { status: 502 });
    const out = { via: "web3forms", to: "the team inbox", cc: TEAM_EMAILS };
    sentSessions.set(sessionId, { at: Date.now(), info: out });
    return Response.json({ ok: true, ...out });
  } catch {
    return Response.json({ ok: false, error: "send_failed", message: "Couldn't reach the team email form" }, { status: 502 });
  }
}
