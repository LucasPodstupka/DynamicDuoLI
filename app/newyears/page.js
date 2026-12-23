import { Suspense } from "react";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import ListingCard from "../../components/ListingCard";
import DealRail from "../../components/DealRail";
import NewYearsForm, { NewYearsFormWithBucket } from "../../components/NewYearsForm";
import NewYearsTeamLinks from "../../components/NewYearsTeamLinks";
import { shortMoney } from "../../lib/listings";
import { siteStats } from "../../lib/site-stats";
import { TEAM_HTML, IG_HTML, IG_EXPLAIN, welcomeQuotes, currentDeals, recentSold } from "../../lib/proof-blocks";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../lib/web3forms";
import { FORM_FH_NOTE } from "../../lib/compliance";
import REV from "../../data/reviews.json";
import "../site-pages.css";
import "../listings/listings.css";
import "../welcome/welcome.css";
import "./newyears.css";

// New Year's mailer landing page (QR codes on letters to past Meta seller leads, ?bucket=1|2|3).
// Modeled on /welcome. Reached by QR code or link, so it stays out of search results.
export const revalidate = 86400;
export const metadata = {
  title: "Happy New Year | Dynamic Duo LI",
  description: "A quick look at who we are, everything we offer, and how we can help whenever you are ready.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/newyears" },
  twitter: { card: "summary_large_image", title: "Happy New Year | Dynamic Duo LI", description: "A quick look at who we are, everything we offer, and how we can help whenever you are ready.", images: ["/og-image.png"] },
  openGraph: { url: "/newyears", title: "Happy New Year | Dynamic Duo LI", description: "A quick look at who we are, everything we offer, and how we can help whenever you are ready.", siteName: "Dynamic Duo LI", type: "website", images: ["/og-image.png"] },
};

// Homepage Zillow total (all three agents). /welcome leaves Lucas's reviews out; this page matches the homepage.
const ZILLOW_TOTAL = siteStats().zillowReviews;

// Same team cards as /welcome, with Lucas's Zillow review link put back so all three link to their reviews.
const NY_TEAM_HTML = TEAM_HTML.replace(
  /<div class="agent agent-lucas"><div class="agent-photo">(<img[^>]*>)<\/div>/,
  '<div class="agent agent-lucas"><a class="agent-photo" href="https://www.zillow.com/profile/lucas6626" target="_blank" rel="noopener noreferrer" aria-label="View Lucas Podstupka\'s Zillow reviews">$1' +
    '<span class="agent-zillow"><span class="agent-zillow-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 11h3v9h14v-9h3z"/></svg></span>View Zillow Reviews <span class="agent-zillow-arr">&rarr;</span></span></a>'
);

const OFFERS = [
  { title: "Selling With a Proven System.", text: "Pricing strategy backed by real comps, high impact photography and twilight shoots, room by room walkthrough videos, paid and organic social distribution, and hands on negotiation from prep through closing." },
  { title: "Buying Your Next Home.", text: "For sellers who are also moving up, downsizing, or relocating, we help structure competitive offers that actually get accepted and coordinate the timing between selling and buying." },
  { title: "In House Mortgage Lending.", text: "Jeff Memisha is both an Associate Broker and a Licensed Loan Officer (NMLS #2042222) at Village Capital Mortgages, giving clients direct access to financing guidance, pre approvals, and smooth closings under one roof." },
  { title: "Rentals and Investment Properties.", text: "Whether a homeowner is weighing renting out their property instead of selling or looking for a rental or investment on Long Island, our team handles leasing and tenant placement using consistent, lawful criteria." },
];

const JUMPS = [
  ["#what-we-offer", "What we offer"], ["#team", "Team"], ["#videos", "Videos"], ["#current-listings", "Current listings"],
  ["#sold", "Sold"], ["#reviews", "Reviews"], ["#next-steps", "Next steps"],
];

export default function NewYears() {
  const d = siteStats();
  const current = currentDeals();
  const sold = recentSold();
  const activeN = current.filter((l) => l.status === "Active").length;
  const pendingN = current.length - activeN;
  return (
    <>
      <SiteHeader />
      <main className="sp wl ny" id="main">
        <section className="sp-hero wrap wl-hero ny-hero">
          <span className="eyebrow">Dynamic Duo LI</span>
          <h1 className="sp-title">Happy New Year.</h1>
          <p className="sp-lead wl-lead">
            Thank you for reaching out to our small local business this past year. Whether we have already met at your home, spoken on the phone, or have not had the chance to connect yet, we want to wish you and your family a great 2027. Here is a quick look at who we are, everything we offer, and how we can help whenever you are ready.
          </p>
          <div className="ny-cta">
            <a className="sp-btn" href="#next-steps">Get an Updated 2027 Home Value</a>
            <a className="sp-btn ghost" href="https://calendly.com/nickbarberio-therealtyadvisors/seller-intro-consultation" target="_blank" rel="noopener noreferrer">Book a 10 Minute Call</a>
          </div>
          <p className="ny-contact">
            Prefer to text? <a href="sms:+15164049544">Text Nick at 516.404.9544</a> or <a href="tel:+15164049544">call 516.404.9544</a>.
          </p>
          <div className="sp-stats wl-stats">
            <div className="sp-stat"><b>{d.allTime.count}</b><span>Homes sold · since {d.allTime.since}</span></div>
            <div className="sp-stat"><b>{shortMoney(d.allTime.volume)}</b><span>Sold volume · since {d.allTime.since}</span></div>
            <div className="sp-stat"><b>{d.last12.count}</b><span>Homes sold · last 12 mo ({shortMoney(d.last12.volume)})</span></div>
            <div className="sp-stat"><b>{ZILLOW_TOTAL}</b><span>Zillow reviews</span></div>
          </div>
          <nav className="wl-jump" aria-label="On this page">
            {JUMPS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          </nav>
        </section>

        <section className="sp-section wrap" id="what-we-offer">
          <span className="eyebrow">Everything we offer</span>
          <h2 className="sp-h2 wl-h2">Full service, all under one roof.</h2>
          <p className="wl-sub">Selling, buying, financing, and rentals across 45+ towns in Nassau and Suffolk, all handled by one local team.</p>
          <div className="ny-offers">
            {OFFERS.map((o, i) => (
              <article className="ny-offer" key={o.title}>
                <span className="ny-offer-num" aria-hidden="true">{i + 1}</span>
                <h3>{o.title}</h3>
                <p>{o.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="sp-section wrap" id="team">
          <span className="eyebrow">Who we are</span>
          <h2 className="sp-h2 wl-h2">The team</h2>
          <div className="wl-team" dangerouslySetInnerHTML={{ __html: NY_TEAM_HTML }} />
          <NewYearsTeamLinks />
        </section>

        <div className="wl-ig" id="videos" dangerouslySetInnerHTML={{ __html: IG_HTML.replace("<!--IG-EXPLAIN-->", IG_EXPLAIN) }} />

        <section className="sp-section wrap" id="current-listings">
          <span className="eyebrow">Current deals</span>
          <h2 className="sp-h2 wl-h2">On the market &amp; under contract</h2>
          <p className="wl-sub">{activeN} active · {pendingN} pending, including buyers we&rsquo;re representing.</p>
          <DealRail label="Current deals">{current.map((l, i) => <ListingCard key={l.mls} l={l} idx={i} />)}</DealRail>
        </section>

        <section className="sp-section wrap" id="sold">
          <span className="eyebrow">Past deals</span>
          <h2 className="sp-h2 wl-h2">Recently sold</h2>
          <p className="wl-sub">
            {d.last12.count} homes and {shortMoney(d.last12.volume)} sold in the last 12 months; {d.allTime.count} homes and {shortMoney(d.allTime.volume)} since {d.allTime.since}.
          </p>
          <DealRail label="Recently sold homes">{sold.map((l, i) => <ListingCard key={l.mls} l={l} idx={i} />)}</DealRail>
          <div className="sp-cta"><a className="sp-btn ghost" href="/listings">See every listing and sale &rarr;</a></div>
        </section>

        <section className="sp-section wrap wl-reviews" id="reviews">
          <span className="eyebrow">Client reviews</span>
          <h2 className="sp-h2 wl-h2">In their words.</h2>
          <p className="wl-sub">{ZILLOW_TOTAL} Zillow reviews. A few recent notes, in their own words.</p>
          <div className="wl-rv-grid">
            {welcomeQuotes().map((q) => (
              <figure className="wl-rv-card" key={q.who}>
                <span className="wl-rv-stars" aria-label={`${q.rating} out of 5 stars`}>{"\u2605".repeat(Math.round(q.rating))}</span>
                <blockquote>&ldquo;{q.quote}&rdquo;</blockquote>
                <figcaption>{q.who}</figcaption>
              </figure>
            ))}
          </div>
          <div className="wl-rv-cta"><a className="sp-btn" href="/reviews">Read full reviews <span aria-hidden="true">&rarr;</span></a></div>
        </section>

        <section className="sp-section wrap" id="next-steps">
          <span className="eyebrow">2027 next steps</span>
          <h2 className="sp-h2 wl-h2">Ready for your next step in 2027?</h2>
          <p className="wl-sub">Tell us where you are at and we will follow up within 24 hours. No pressure, no spam, just straight talk.</p>
          <Suspense fallback={<NewYearsForm accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} fhNote={FORM_FH_NOTE} />}>
            <NewYearsFormWithBucket accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} fhNote={FORM_FH_NOTE} />
          </Suspense>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
