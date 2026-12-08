import { EVENTS, eventRow, toSheet, makeLimiter } from "../../../../lib/second-look";

// Open / event log for /second-look. Writes to the Google Sheet OPENS tab when
// SECOND_LOOK_SHEET_WEBHOOK_URL is set; otherwise a one-line server log.
// Stores code, Eastern timestamp, phone/desktop, bot flag. Never an IP address.
export const dynamic = "force-dynamic";
const allow = makeLimiter(300, 60_000);

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch {}
  const event = String(body.event || "");
  if (!EVENTS.includes(event) || event === "form_submitted") return new Response(null, { status: 204 }); // form_submitted is logged by /submit
  if (!allow()) return new Response(null, { status: 204 });
  const row = eventRow(event, body.code, req.headers);
  const sent = await toSheet(row);
  if (!sent) console.log("second-look event", JSON.stringify(row));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
