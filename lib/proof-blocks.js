// Shared "proof" blocks for the hidden client pages (/welcome and /second-look):
// team cards and Instagram section reused from the homepage markup, the Zillow review total,
// short review quotes, and the current / recently sold deal lists. Server-only (no client code).
import { publicListings, allDeals, officeListings } from "./listings";
import { zillowReviewCounts } from "./review-counts";
import { MARKUP } from "./home-markup";
import REV from "../data/reviews.json";

// Reuse the homepage's team cards and Instagram section as-is (no scroll-reveal script on this page).
const noReveal = (html) => html.replace(/ reveal\b/g, "").replace(/ data-d="\d"/g, "");
function divBlock(start) {
  const re = /<\/?div\b[^>]*>/g;
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(MARKUP))) {
    depth += m[0][1] === "/" ? -1 : 1;
    if (depth === 0) return MARKUP.slice(start, re.lastIndex);
  }
  return "";
}
// Combined Zillow total is the sum of each agent's count. On this page only, drop
// Lucas's 4 reviews (he'll be added back later). Home and /reviews stay unchanged.
export const ZILLOW_REVIEWS = zillowReviewCounts().withoutLucas;

// Even-cropped team photos live in /public/team for an easy later rollout.
// On this page only: swap the shared homepage files for those crops.
const TEAM_PHOTO = { nick: "/team/nick.jpg", jeff: "/team/jeff.jpg", lucas: "/team/lucas.jpg" };

// Short quotes, verbatim from data/reviews.json. Nick and Jeff only; trim mid-sentence with an ellipsis.
const QUOTE_PICKS = [
  { key: "nick", reviewer: "Maria Randazzo", end: "He is incredible and very knowledgeable!" },
  { key: "nick", reviewer: "robhert5233", end: "their communication was excellent" },
  { key: "jeff", reviewer: "William Loughlin", end: "overall homebuying process very easy." },
];
function reviewByline(reviewer) {
  const base = String(reviewer).split(/\s+from\s+/)[0].trim();
  return /\d/.test(base) || !/\s/.test(base) ? base : base.split(/\s+/)[0];
}
export function welcomeQuotes() {
  return QUOTE_PICKS.map((p) => {
    const a = REV.agents.find((x) => x.key === p.key);
    const r = a.reviews.find((x) => x.reviewer === p.reviewer || x.reviewer.startsWith(p.reviewer + " "));
    const i = r.text.indexOf(p.end);
    if (i < 0) throw new Error("Welcome quote not found in reviews data: " + p.reviewer);
    let quote = r.text.slice(0, i + p.end.length);
    if (quote.length < r.text.length && !/[.!?]$/.test(quote)) {
      quote = quote.replace(/[\s.,;:—–-]+$/, "") + "\u2026";
    }
    return { quote, who: reviewByline(r.reviewer), rating: r.rating || a.rating };
  });
}

// Drop Lucas's Zillow review link and badge; keep photo, name, bio and contact.
function withoutLucasReviews(html) {
  return html.replace(/<a class="agent-photo"[^>]*>[\s\S]*?<\/a>/, (m) => {
    if (!/Lucas Podstupka'?s Zillow reviews|lucas6626/.test(m)) return m;
    const img = m.match(/<img class="ph-color"[^>]*>/);
    return `<div class="agent-photo">${img ? img[0] : ""}</div>`;
  });
}

// Order on this page: Nick, Jeff, Lucas.
const agent = (k) => {
  const html = divBlock(MARKUP.indexOf(`<div class="agent reveal agent-${k}">`));
  return k === "lucas" ? withoutLucasReviews(html) : html;
};
export const TEAM_HTML = noReveal(`<div class="team">${["nick", "jeff", "lucas"].map(agent).join("")}</div>`)
  .replace("/nick_color.jpg", TEAM_PHOTO.nick)
  .replace("/jeff_color.jpg", TEAM_PHOTO.jeff)
  .replace("/lucas_color.jpg", TEAM_PHOTO.lucas);
const igAt = MARKUP.indexOf('<section class="igsec"');
export const IG_HTML = noReveal(MARKUP.slice(igAt, MARKUP.indexOf("</section>", igAt) + "</section>".length))
  .replace(/<span class="eyebrow">Follow Along<\/span>/, '<span class="eyebrow">How we market your home</span>')
  .replace(/<h2 class="ig-title">[\s\S]*?<\/h2>/, '<h2 class="ig-title">Our walkthrough videos.</h2>')
  .replace(/<p class="ig-sub">[\s\S]*?<\/p>/, '<!--IG-EXPLAIN-->');
export const IG_EXPLAIN =
  '<ol class="wl-how">' +
  '<li><b>We film it</b><span>Every home we list gets a video walkthrough, room by room.</span></li>' +
  '<li><b>We post it</b><span>The video goes on our Instagram, @dynamicduoli, so buyers can tour your home from their phone.</span></li>' +
  '<li><b>Buyers comment, we follow up</b><span>When someone comments the keyword on the video, we automatically send them the listing information. It&rsquo;s how we funnel buyers in for your home.</span></li>' +
  '</ol>';

// Licensed titles by person (NY): used where a page needs the compliant titles regardless of
// what the shared homepage markup says.
export const LICENSED_TITLES = {
  nick: "Licensed Associate Real Estate Broker",
  jeff: "Licensed Associate Real Estate Broker · Licensed Loan Officer · NMLS #2042222",
  lucas: "Licensed Real Estate Salesperson",
};
export function teamHtmlWithTitles(titles = LICENSED_TITLES) {
  return noReveal(`<div class="team">${["nick", "jeff", "lucas"].map((k) =>
    agent(k).replace(/(<span class="agent-role">)[\s\S]*?(<\/span>)/, (_, a, b) => a + titles[k] + b)).join("")}</div>`)
    .replace("/nick_color.jpg", TEAM_PHOTO.nick)
    .replace("/jeff_color.jpg", TEAM_PHOTO.jeff)
    .replace("/lucas_color.jpg", TEAM_PHOTO.lucas);
}

// Actives first, and within each group homes with photos before "photos coming soon".
export function currentDeals() {
  return publicListings().filter((l) => l.status === "Active" || l.status === "Pending")
    .sort((a, b) => (a.status === "Active" ? 0 : 2) + (a.photos && a.photos.length ? 0 : 1) - ((b.status === "Active" ? 0 : 2) + (b.photos && b.photos.length ? 0 : 1)));
}
export function recentSold() {
  return allDeals().filter((l) => l.status === "Sold" && l.soldDate && !l.nyc && l.photos && l.photos.length)
    .sort((a, b) => b.soldDate.localeCompare(a.soldDate)).slice(0, 12);
}

// /relist only: office listings where one of the three team agents (Lucas, Nick, Jeff) is the
// list or co-list agent, e.g. 1837 Dogwood Lane (co-listed by Jeff). Office listings whose agents
// are outside the team stay off.
const TEAM_AGENT_RE = /\b(lucas podstupka|nic(k|olas) barberio|jeff(rey)? memisha)\b/i;
export function teamOfficeCurrent() {
  return officeListings().filter((l) => (l.status === "Active" || l.status === "Pending")
    && !/rent|lease/i.test(l.propertyType || "")
    && [...(l.listAgents || []), l.listAgent].some((a) => TEAM_AGENT_RE.test(a || "")));
}
