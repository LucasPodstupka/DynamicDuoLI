import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import { GradeTracker, GradeRows, GradeForm } from "../../components/GradeCard";
import { teamHtmlWithTitles, LICENSED_TITLES } from "../../lib/proof-blocks";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../lib/web3forms";
import "../site-pages.css";
import "../welcome/welcome.css";
import "../relist/relist.css";
import "./grade.css";

// /grade: hidden page behind the QR code on the report card mailer for expired listings.
// Short on purpose: the card's five lines, our answer to each, then the form. Not in the nav,
// footer or sitemap; never indexed. /relist is separate and unchanged.
const TITLE = "How did your last listing score?";
const DESC = "See what we'd do differently, and get a free second opinion on your old listing.";
export const metadata = {
  title: TITLE,
  description: DESC,
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/grade" },
};

// Keep these lines word for word the same as the printed card.
const ROWS = [
  { line: "I knew what the plan was.", ours: "You get a written launch plan with exact dates for photos, video, live date, first open house and first review of results." },
  { line: "I heard what buyers thought.", ours: "We track every open house visitor and every agent who shows the home. Their feedback comes back to you in a weekly report, on the same day each week." },
  { line: "I knew what was being done to find buyers.", ours: "Professional photos, drone shots and real sunset twilight photos. A speed tour and full walkthrough on @dynamicduoli. Emails to New York City realtors, and mailers to the neighborhood on launch day." },
  { line: "I saw the proof behind the price.", ours: "We put the comps side by side, same size, same area, same condition, so you can judge the price yourself. If it has to move, you'll see exactly why." },
  { line: "It felt organized.", ours: "Three full-time agents work your listing, so your calls get answered and you always know what's next." },
];
const EXTRAS = ["This wasn't my first try.", "Honestly, I'm not sure what went wrong."];

// Real estate titles only: no mortgage licensing or cross-promotion on this mailer.
const TEAM_HTML = teamHtmlWithTitles({ ...LICENSED_TITLES, jeff: "Licensed Associate Real Estate Broker" });

export default function Grade() {
  return (
    <>
      <SiteHeader minimal />
      <GradeTracker />
      <main className="sp wl sl gr" id="main">
        <section className="sp-section wrap gr-top">
          <span className="eyebrow">Dynamic Duo LI | The Realty Advisors</span>
          <h1 className="sp-title">How did your last listing score?</h1>
          <p className="sp-lead gr-lead">Here are the same five lines from your card, and what we&rsquo;d do about each one. Tap your grades and we&rsquo;ll go over them with you, or <a href="#review">skip to the free second opinion</a>.</p>
          <GradeRows rows={ROWS} extras={EXTRAS} />
        </section>

        <section className="sp-section wrap" id="review">
          <h2 className="sp-h2 wl-h2">Now get a second opinion. It&rsquo;s free.</h2>
          <p className="wl-sub sl-offer">We&rsquo;ll go through your old listing and tell you what we&rsquo;d change and what we&rsquo;d leave alone. If we think you should wait, we&rsquo;ll say that too. You don&rsquo;t have to hire us.</p>
          <GradeForm accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} />
          <p className="gr-call">Rather talk? Call or text Nick: <a href="tel:+15164049544">516-404-9544</a></p>
        </section>

        <section className="sp-section wrap" id="team">
          <h2 className="sp-h2 wl-h2">Who you&rsquo;d be talking to.</h2>
          <div className="wl-team" dangerouslySetInnerHTML={{ __html: TEAM_HTML }} />
          <p className="gr-small">If your home is currently listed with a broker, please disregard this. Dynamic Duo LI | The Realty Advisors, 3341 Park Ave, Wantagh, NY 11793. Equal Housing Opportunity.</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
