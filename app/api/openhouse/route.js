import { makeLimiter, easternIso } from "../../../lib/second-look";
import { BUYER_TYPES } from "../../../lib/openhouseFollowup";

// Server copy of an /openhouse sign-in. Forwards the row to a Google Sheet web app when
// OPEN_HOUSE_SHEET_WEBHOOK_URL is set (optional OPEN_HOUSE_SHEET_SECRET is sent as "key").
// Without it, nothing is stored server-side: the lead still emails the team (Web3Forms, from
// the browser) and stays in the iPad's local sign-in log. No IPs are read or stored.
export const dynamic = "force-dynamic";
const allow = makeLimiter(60, 60_000);
const s = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
const cell = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v); // keep sheet cells from being read as formulas

export async function POST(req) {
  let b = {};
  try { b = await req.json(); } catch {}
  if (b.website || b.botcheck) return Response.json({ ok: true, stored: false }); // honeypot
  const phone = s(b.phone, 40);
  if (!s(b.name, 100) || (b.agent === "Yes" && (!s(b.agentName, 100) || !s(b.agentContact, 160))) || phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "fields" }, { status: 400 });
  if (!allow()) return Response.json({ ok: false, error: "busy" }, { status: 429 });
  const url = process.env.OPEN_HOUSE_SHEET_WEBHOOK_URL || "";
  if (!url) return Response.json({ ok: true, stored: false });
  const row = {
    type: "open_house_signin",
    id: s(b.id, 60),
    signed_in_at: s(b.at, 40),
    received_at: easternIso(),
    open_house_address: cell(s(b.ohAddress, 200)),
    open_house_town: cell(s(b.ohTown, 100)),
    mls: s(b.mls, 20),
    name: cell(s(b.name, 100)),
    current_street: cell(s(b.currentStreet != null ? b.currentStreet : b.currentAddress, 200)),
    current_town: cell(s(b.currentTown, 100)),
    phone: cell(phone),
    email: cell(s(b.email, 160)),
    own_or_rent: ["Own", "Rent"].includes(b.ownRent) ? b.ownRent : "",
    working_with_agent: b.agent === "Yes" ? "Yes" : "No",
    agent_name: b.agent === "Yes" ? cell(s(b.agentName, 100)) : "",
    agent_phone_or_brokerage: b.agent === "Yes" ? cell(s(b.agentContact, 160)) : "",
    buyer_types: cell(BUYER_TYPES.filter(([k]) => Array.isArray(b.buyerTypes) && b.buyerTypes.includes(k)).map(([, l]) => l).join(", ")),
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
