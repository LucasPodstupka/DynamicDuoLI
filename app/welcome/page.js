import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import ListingCard from "../../components/ListingCard";
import DealRail from "../../components/DealRail";
import ClientFeedback from "../../components/ClientFeedback";
import { shortMoney } from "../../lib/listings";
import { siteStats } from "../../lib/site-stats";
import { TEAM_HTML, IG_HTML, IG_EXPLAIN, welcomeQuotes, currentDeals, recentSold } from "../../lib/proof-blocks";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../lib/web3forms";
import "../site-pages.css";
import "../listings/listings.css";
import "./welcome.css";

// Hidden client page: sent by link after a listing appointment.
// Not linked from the nav, footer or sitemap, and kept out of search results.
export const revalidate = 86400;
export const metadata = {
  title: "Thanks for Meeting | Dynamic Duo LI",
  description: "A little more about our team: Nick, Jeff and Lucas at Dynamic Duo LI, our walkthrough videos, and the homes we've sold.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/welcome" },
  openGraph: { url: "/welcome", title: "Thanks for Meeting | Dynamic Duo LI", description: "A little more about our team, our videos and the homes we've sold.", siteName: "Dynamic Duo LI", type: "website", images: ["/og-image.png"] },
};

export default function Welcome() {
  const d = siteStats();
  const ZILLOW_REVIEWS = d.zillowReviewsWithoutLucas;
  const current = currentDeals();
  const sold = recentSold();
  const activeN = current.filter((l) => l.status === "Active").length;
  const pendingN = current.length - activeN;
  return (
    <>
      <SiteHeader />
      <main className="sp wl" id="main">
        <section className="sp-hero wrap wl-hero">
          <span className="eyebrow">Dynamic Duo LI</span>
          <h1 className="sp-title">Thanks for meeting.</h1>
          <p className="sp-lead wl-lead">Thanks for inviting us into your home. It was a pleasure meeting you.</p>
          <p className="wl-lead2">Here&rsquo;s a little additional information about our team.</p>
          <div className="sp-stats wl-stats">
            <div className="sp-stat"><b>{d.allTime.count}</b><span>Homes sold · since {d.allTime.since}</span></div>
            <div className="sp-stat"><b>{shortMoney(d.allTime.volume)}</b><span>Sold volume · since {d.allTime.since}</span></div>
            <div className="sp-stat"><b>{d.last12.count}</b><span>Homes sold · last 12 mo</span></div>
            <div className="sp-stat"><b>{ZILLOW_REVIEWS}</b><span>Zillow reviews</span></div>
          </div>
          <nav className="wl-jump" aria-label="On this page">
            <a href="#team">Team</a><a href="#instagram">Videos</a><a href="#current">Current listings</a><a href="#sold">Sold</a><a href="#reviews">Reviews</a><a href="#feedback">Questions</a>
          </nav>
        </section>

        <section className="sp-section wrap" id="team">
          <span className="eyebrow">Who we are</span>
          <h2 className="sp-h2 wl-h2">The team</h2>
          <div className="wl-team" dangerouslySetInnerHTML={{ __html: TEAM_HTML }} />
        </section>

        <div className="wl-ig" dangerouslySetInnerHTML={{ __html: IG_HTML.replace("<!--IG-EXPLAIN-->", IG_EXPLAIN) }} />

        <section className="sp-section wrap" id="current">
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
          <p className="wl-sub">{ZILLOW_REVIEWS} Zillow reviews. A few recent notes, in their own words.</p>
          <div className="wl-rv-grid">
            {welcomeQuotes().map((q) => (
              <figure className="wl-rv-card" key={q.who}>
                <span className="wl-rv-stars" aria-label={`${q.rating} out of 5 stars`}>{"\u2605".repeat(Math.round(q.rating))}</span>
                <blockquote>&ldquo;{q.quote}&rdquo;</blockquote>
                <figcaption>&mdash; {q.who}</figcaption>
              </figure>
            ))}
          </div>
          <div className="wl-rv-cta"><a className="sp-btn" href="/reviews">Read full reviews <span aria-hidden="true">&rarr;</span></a></div>
        </section>

        <section className="sp-section wrap" id="feedback">
          <span className="eyebrow">Your feedback</span>
          <h2 className="sp-h2 wl-h2">How&rsquo;d we do?</h2>
          <p className="wl-sub">Rate your appointment out of five stars, and leave any questions or comments. It&rsquo;s anonymous unless you add your name.</p>
          <ClientFeedback accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
