import { eventRow, toSheet, makeLimiter, easternIso, isBot, normCode } from "../../../../lib/second-look";

// Sheet copy of a /second-look form request (SUBMISSIONS tab) plus the form_submitted event.
// The email itself goes from the browser through Web3Forms, the same pipeline as /welcome.
export const dynamic = "force-dynamic";
const allow = makeLimiter(30, 60_000);
const s = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
// Keep sheet cells from being read as formulas.
const cell = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v);

export async function POST(req) {
  let b = {};
  try { b = await req.json(); } catch {}
  if (b.website || b.botcheck) return Response.json({ ok: true }); // honeypot
  const phone = s(b.phone, 40);
  if (phone.replace(/\D/g, "").length < 10) return Response.json({ ok: false, error: "phone" }, { status: 400 });
  if (!allow()) return Response.json({ ok: true });
  const ua = req.headers.get("user-agent") || "";
  const row = {
    type: "submission",
    ...(normCode(b.code) ? { code: normCode(b.code) } : {}),
    timestamp: easternIso(),
    address: cell(s(b.address, 200)),
    name: cell(s(b.name, 100)),
    phone: cell(phone),
    best_time: ["Morning", "Afternoon", "Evening", "Anytime"].includes(b.bestTime) ? b.bestTime : "",
    notes: cell(s(b.notes, 2000)),
    checked: cell(s(b.checked, 1200)),
    bot: isBot(ua),
  };
  const ev = eventRow("form_submitted", b.code, req.headers);
  const [a] = await Promise.all([toSheet(row), toSheet(ev)]);
  if (!a) console.log("second-look submission (sheet not configured)", JSON.stringify({ code: row.code, timestamp: row.timestamp }));
  return Response.json({ ok: true });
}
