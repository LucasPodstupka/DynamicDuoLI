// Post-open-house follow-up emails. The team sends these from the /openhouse team panel: by hand
// (a prefilled mailto: link or copy + paste), or with "Send all follow-ups", which goes through
// /api/openhouse/followups (Resend) only when a team member taps it and confirms. Nothing on the
// site emails visitors automatically.

export const SITE_URL = "https://www.dynamicduoli.com"; // canonical site URL (app/layout.js)
export const INSTAGRAM_URL = "https://instagram.com/dynamicduoli"; // header link (components/SiteChrome.js)
// Office address as published on the site (app/layout.js structured data, app/privacy).
export const OFFICE_LINE = "Dynamic Duo LI · The Realty Advisors · 3341 Park Avenue, Wantagh, NY 11793";
export const OPTOUT_LINE = "If you'd rather not get emails from us, just reply and let us know.";

// Optional "which of these fits you" checkboxes on the sign-in form.
export const BUYER_TYPES = [
  ["first_time", "First-time home buyer"],
  ["investor", "Investor"],
  ["upgrading", "Upgrading"],
  ["downsizing", "Downsizing"],
];
export const buyerTypeLabels = (keys) => BUYER_TYPES.filter(([k]) => Array.isArray(keys) && keys.includes(k)).map(([, l]) => l);

// Exactly one box checked picks that version. None, or more than one, gets the general version.
export function pickTemplate(keys) {
  const k = BUYER_TYPES.filter(([key]) => Array.isArray(keys) && keys.includes(key)).map(([key]) => key);
  return k.length === 1 ? k[0] : "general";
}
export const TEMPLATE_NAMES = { first_time: "First-time buyer", investor: "Investor", upgrading: "Upgrading", downsizing: "Downsizing", general: "General" };

export const firstName = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  // Test sign-ins are named "TEST Dana ...", so skip a leading TEST marker.
  if (parts.length > 1 && /^test$/i.test(parts[0])) parts.shift();
  const n = parts[0] || "";
  return n && n === n.toLowerCase() ? n.charAt(0).toUpperCase() + n.slice(1) : n;
};

// Public feedback page link for one visitor: /openhouse/feedback?h=<MLS# or o>&a=<street>&t=<town>&n=<first name>
export function feedbackLink({ mls, ohAddress, ohTown, name }) {
  const q = new URLSearchParams();
  q.set("h", mls || "o");
  if (ohAddress) q.set("a", ohAddress);
  if (ohTown) q.set("t", ohTown);
  const n = firstName(name);
  if (n) q.set("n", n);
  return SITE_URL + "/openhouse/feedback?" + q.toString().replace(/\+/g, "%20");
}

const LINES = {
  first_time: "If it's your first time buying, we can set you up with a free buyer consultation, in person or over Zoom. We'll go over the whole process and what you can afford, so you know what to expect.",
  investor: "If you're looking at it as an investment, we can set you up with a free buyer consultation, in person or over Zoom. We can go over the numbers and show you other options, including off-market deals.",
  upgrading: "If you're thinking about upgrading, we can set you up with a free buyer consultation, in person or over Zoom. We can talk about timing your sale and finding the right next home.",
  downsizing: "If you're thinking about downsizing, we can set you up with a free buyer consultation, in person or over Zoom. We can talk about selling your current home and finding something that fits better.",
  general: "If you want help with your search, we offer a free buyer consultation, in person or over Zoom.",
};

// hostFirst: first name of whoever ran the open house (the sign-off). Defaults to Lucas for
// sign-ins saved before team sign-in existed.
export function followupEmail(lead, hostFirst) {
  const tpl = pickTemplate(lead.buyerTypes);
  const n = firstName(lead.name);
  const where = lead.ohTown ? lead.ohAddress + " in " + lead.ohTown : lead.ohAddress;
  const subject = "Thanks for stopping by " + lead.ohAddress;
  const body = [
    (n ? "Hi " + n : "Hi") + ",",
    "",
    "It was nice meeting you at the open house at " + where + ".",
    "",
    "What did you think of the house? There's a quick page below where you can share your thoughts and sign up to get an email every time we get a new listing.",
    "",
    LINES[tpl],
    "",
    "Thanks, " + (hostFirst || "Lucas"),
    "",
    "Share your thoughts on the house:",
    feedbackLink(lead),
    "",
    "Website:",
    SITE_URL,
    "",
    "Instagram:",
    INSTAGRAM_URL,
    "",
    "--",
    OFFICE_LINE,
    OPTOUT_LINE,
  ].join("\n");
  return { tpl, templateName: TEMPLATE_NAMES[tpl], subject, body };
}

export function mailtoHref(lead, hostFirst, cc = []) {
  const { subject, body } = followupEmail(lead, hostFirst);
  // encodeURIComponent turns spaces into %20 (a "+" would show up literally in some mail apps).
  const q = (cc.length ? "cc=" + cc.map(encodeURIComponent).join(",") + "&" : "") + "subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  return "mailto:" + encodeURIComponent(lead.email) + "?" + q;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const linkify = (line) => esc(line).replace(/https:\/\/[^\s<]+/g, (u) => '<a href="' + u + '" style="color:#1a4f8b">' + u + "</a>");

// Simple HTML version of the same email: same text, clickable links, small footer.
export function followupHtml(lead, hostFirst) {
  const { body } = followupEmail(lead, hostFirst);
  const lines = body.split("\n");
  const cut = lines.lastIndexOf("--");
  const main = cut > 0 ? lines.slice(0, cut) : lines;
  const foot = cut > 0 ? lines.slice(cut + 1) : [];
  const para = (ls) => ls.map((l) => (l ? linkify(l) : "")).join("<br>");
  return '<!doctype html><html><body style="margin:0;padding:0;background:#ffffff">'
    + '<div style="max-width:600px;margin:0 auto;padding:24px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1d2a3a">'
    + '<p style="margin:0">' + para(main) + "</p>"
    + (foot.length ? '<p style="margin:28px 0 0;padding-top:14px;border-top:1px solid #e2ddd2;font-size:12px;line-height:1.5;color:#6b7280">' + para(foot) + "</p>" : "")
    + "</div></body></html>";
}
