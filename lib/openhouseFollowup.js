// Post-open-house follow-up emails. The team sends these by hand from the /openhouse team panel
// (a prefilled mailto: link or copy + paste). Nothing here sends email, and nothing on the site
// emails visitors automatically.

export const SITE_URL = "https://www.dynamicduoli.com"; // canonical site URL (app/layout.js)
export const INSTAGRAM_URL = "https://instagram.com/dynamicduoli"; // header link (components/SiteChrome.js)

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

export function followupEmail(lead) {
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
    "Thanks, Lucas",
    "",
    "Share your thoughts on the house:",
    feedbackLink(lead),
    "",
    "Website:",
    SITE_URL,
    "",
    "Instagram:",
    INSTAGRAM_URL,
  ].join("\n");
  return { tpl, templateName: TEMPLATE_NAMES[tpl], subject, body };
}

export function mailtoHref(lead) {
  const { subject, body } = followupEmail(lead);
  // encodeURIComponent turns spaces into %20 (a "+" would show up literally in some mail apps).
  return "mailto:" + encodeURIComponent(lead.email) + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}
