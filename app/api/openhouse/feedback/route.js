import { makeLimiter, easternIso } from "../../../../lib/second-look";

// Server copy of an /openhouse/feedback submission (thoughts on the house, buyer consultation,
// new-listing email alerts). Forwards the row to the same Google Sheet web app as sign-ins when
// OPEN_HOUSE_SHEET_WEBHOOK_URL is set (optional OPEN_HOUSE_SHEET_SECRET is sent as "key"), with
// type "open_house_feedback". Without it nothing is stored server-side: the feedback still emails
// the team through Web3Forms from the browser. No IPs are read or stored. Nothing is emailed to
// the visitor from here.
export const dynamic = "force-dynamic";
const allow = makeLimiter(30, 60_000);
const s = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
const cell = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v); // keep sheet cells from being read as formulas
const CONSULT = ["In person", "Over Zoom", "Either", "No thanks"];
const yn = (v) => (v === true || v === "Yes" ? "Yes" : "No");

export async function POST(req) {
  let b = {};
  try { b = await req.json(); } catch {}
  if (b.website || b.botcheck) return Response.json({ ok: true, stored: false }); // honeypot
  const rating = Number(b.rating);
  const hasRating = Number.isInteger(rating) && rating >= 1 && rating <= 5;
  const name = s(b.name, 100), email = s(b.email, 160), phone = s(b.phone, 40);
  const alerts = yn(b.listingAlerts);
  if (!hasRating && !s(b.comment, 2000) && !CONSULT.includes(b.consult) && alerts === "No") return Response.json({ ok: false, error: "empty" }, { status: 400 });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ ok: false, error: "email" }, { status: 400 });
  if (alerts === "Yes" && !email) return Response.json({ ok: false, error: "email" }, { status: 400 });
  if (!allow()) return Response.json({ ok: false, error: "busy" }, { status: 429 });
  const url = process.env.OPEN_HOUSE_SHEET_WEBHOOK_URL || "";
  if (!url) return Response.json({ ok: true, stored: false });
  const row = {
    type: "open_house_feedback",
    received_at: easternIso(),
    open_house_id: s(b.h, 40),
    open_house_address: cell(s(b.ohAddress, 200)),
    open_house_town: cell(s(b.ohTown, 100)),
    name: cell(name),
    email: cell(email),
    phone: cell(phone),
    rating: hasRating ? String(rating) : "",
    comment: cell(s(b.comment, 2000)),
    buyer_consultation: CONSULT.includes(b.consult) ? b.consult : "",
    listing_alerts: alerts,
    test: b.test ? "TEST" : "",
    key: process.env.OPEN_HOUSE_SHEET_SECRET || undefined,
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // Apps Script reads e.postData.contents
      body: JSON.stringify(row),
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
    });
    return Response.json({ ok: true, stored: res.ok });
  } catch {
    return Response.json({ ok: true, stored: false });
  }
}
