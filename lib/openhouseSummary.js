// Open house summary email: one email after the open house ends, listing everyone who signed in.
// Built on the server (/api/openhouse/summary) from the rows the iPad posts. The time helpers are
// also used by the kiosk on the iPad. Times are always America/New_York.

export const OH_TZ = "America/New_York";
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isTime = (t) => TIME_RE.test(String(t || ""));
export const isDate = (d) => DATE_RE.test(String(d || ""));

// "YYYY-MM-DD" for a moment, in ET.
export function easternDate(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: OH_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day;
}

// Milliseconds (UTC) of a wall-clock ET date + time.
export function easternMs(date, time) {
  if (!isDate(date) || !isTime(time)) return NaN;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  // offset of ET at that moment
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: OH_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return guess - (asUtc - guess);
}

const parts12 = (t) => {
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { txt: h12 + ":" + String(m).padStart(2, "0"), ap };
};
// "12:00" -> "12:00 PM"
export function fmtTime(t) {
  if (!isTime(t)) return "";
  const p = parts12(t);
  return p.txt + " " + p.ap;
}
// "12:00","14:00" -> "12:00–2:00 PM"; "11:00","13:00" -> "11:00 AM–1:00 PM"
export function fmtWindow(start, end) {
  if (!isTime(start) || !isTime(end)) return "";
  const a = parts12(start), b = parts12(end);
  return (a.ap === b.ap ? a.txt : a.txt + " " + a.ap) + "–" + b.txt + " " + b.ap;
}
// "2026-12-19" -> "Sat, Dec 19, 2026"
export function fmtDate(date) {
  if (!isDate(date)) return "";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
// "2026-12-19" -> "Dec 19, 2026"
export function fmtDateShort(date) {
  if (!isDate(date)) return "";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}
// Sign-in timestamp -> "12:34 PM"
export function fmtSigninTime(iso) {
  try { return new Date(iso).toLocaleTimeString("en-US", { timeZone: OH_TZ, hour: "numeric", minute: "2-digit" }); } catch { return ""; }
}

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

export const SUMMARY_COLS = ["Name", "Current street address", "Current town", "Phone", "Email", "Own or rent", "Working with an agent", "Agent info", "Buyer type", "Signed in (ET)"];
export const rowCells = (r) => [r.name, r.currentStreet, r.currentTown, r.phone, r.email, r.ownRent, r.agent, r.agentInfo, r.buyerType, fmtSigninTime(r.at)];

export function summaryCsv(rows) {
  return "\uFEFF" + [SUMMARY_COLS, ...rows.map(rowCells)].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// s: { address, town, mls, date, start, end, hostName, cohostNames: [], endedEarly, endedAt, total }
// rows: cleaned rows (already capped)
// attached: true when the CSV is a real attachment (Gmail); false when it is pasted into the message (Web3Forms).
export function summaryEmail(s, rows, attached = true) {
  const n = s.total;
  const people = n + (n === 1 ? " person" : " people");
  const subject = "Open house sign-ins: " + s.address + ", " + fmtDateShort(s.date) + " (" + people + ")";
  const win = fmtWindow(s.start, s.end);
  const when = fmtDate(s.date) + (win ? ", " + win : "");
  const endedNote = s.endedEarly ? "Ended early" + (s.endedAt ? " at " + fmtSigninTime(s.endedAt) : "") + "." : "";
  const info = [
    ["Address", s.address],
    ["Town", s.town || "Not given"],
    ["MLS #", s.mls || "Not given"],
    ["Date and time", when],
    ["Host", s.hostName || "Not signed in (team PIN setup)"],
    ["Co-hosts", s.cohostNames.length ? s.cohostNames.join(", ") : "None"],
    ["Sign-ins", String(n)],
  ];
  const truncNote = n > rows.length ? "Showing the first " + rows.length + " of " + n + " sign-ins." : "";

  const textLines = [
    n ? people + " signed in at the open house." : "Nobody signed in at the open house.",
    endedNote,
    "",
    ...info.map(([k, v]) => k + ": " + v),
  ].filter((x, i) => x !== "" || i === 2);
  if (n) {
    textLines.push("");
    if (truncNote) textLines.push(truncNote);
    rows.forEach((r, i) => {
      const c = rowCells(r);
      textLines.push((i + 1) + ". " + c[0]);
      textLines.push("   Current address: " + ([c[1], c[2]].filter(Boolean).join(", ") || "Not given"));
      textLines.push("   Phone: " + (c[3] || "Not given") + "   Email: " + (c[4] || "Not given"));
      textLines.push("   Own or rent: " + (c[5] || "Not given") + "   Working with an agent: " + c[6] + (c[7] ? " (" + c[7] + ")" : ""));
      textLines.push("   Buyer type: " + (c[8] || "None checked") + "   Signed in: " + c[9]);
    });
    textLines.push("", (attached ? "The full list is attached as a CSV." : "The full list is included below as CSV."));
  }
  textLines.push("", "Sent automatically from the open house sign-in on dynamicduoli.com.");
  const text = textLines.join("\n");

  const td = 'style="padding:7px 9px;border-bottom:1px solid #e6e1d6;vertical-align:top"';
  const th = 'style="padding:7px 9px;border-bottom:2px solid #1d2a3a;text-align:left;font-size:12px;color:#4b5563;white-space:nowrap"';
  const html = '<!doctype html><html><body style="margin:0;padding:0;background:#ffffff">'
    + '<div style="max-width:900px;margin:0 auto;padding:20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1d2a3a">'
    + '<h2 style="margin:0 0 4px;font-size:20px">' + esc(n ? people + " signed in at the open house" : "Nobody signed in at the open house") + "</h2>"
    + (endedNote ? '<p style="margin:0 0 10px;color:#6b7280">' + esc(endedNote) + "</p>" : "")
    + '<table role="presentation" style="border-collapse:collapse;margin:12px 0 18px;font-size:14px">'
    + info.map(([k, v]) => '<tr><td style="padding:3px 16px 3px 0;color:#6b7280;white-space:nowrap">' + esc(k) + '</td><td style="padding:3px 0"><b>' + esc(v) + "</b></td></tr>").join("")
    + "</table>"
    + (n
      ? (truncNote ? '<p style="margin:0 0 8px;color:#6b7280">' + esc(truncNote) + "</p>" : "")
        + '<table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr>' + SUMMARY_COLS.map((c) => "<th " + th + ">" + esc(c) + "</th>").join("") + "</tr></thead><tbody>"
        + rows.map((r) => "<tr>" + rowCells(r).map((c) => "<td " + td + ">" + esc(c) + "</td>").join("") + "</tr>").join("")
        + "</tbody></table>"
        + '<p style="margin:12px 0 0;color:#6b7280">The full list is attached as a CSV.</p>'
      : "")
    + '<p style="margin:18px 0 0;font-size:12px;color:#9ca3af">Sent automatically from the open house sign-in on dynamicduoli.com.</p>'
    + "</div></body></html>";
  return { subject, text, html };
}
