import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import { GradeTracker, GradeRows, GradeForm } from "../../components/GradeCard";
import { teamHtmlWithTitles, LICENSED_TITLES } from "../../lib/proof-blocks";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../lib/web3forms";
import "../site-pages.css";
import "../welcome/welcome.css";
import "../relist/relist.css";
import "./grade.css";

// /grade: hidden page behind the QR code on the report card mailer for expired listings.
// Short on purpose: the card's five questions, our answer to each, then the form. Not in the nav,
// footer or sitemap; never indexed. /relist is separate and unchanged.
const TITLE = "Go ahead. Grade us.";
const DESC = "Our answers to the five questions on your card, and a free second opinion on your old listing.";
export const metadata = {
  title: TITLE,
  description: DESC,
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/grade" },
};

// Keep these questions word for word, and in the same order, as the printed card.
// Every answer restates what /relist already says we do.
const ROWS = [
  { q: "What will you do besides put it on the MLS?", a: "Professional photos, drone shots and real sunset twilight photos. A speed tour and a full walkthrough on @dynamicduoli. Emails to New York City realtors who aren't on our MLS, and mailers to your neighborhood that land on launch day." },
  { q: "Which comps back up your price?", a: "We can't name them until we've looked at your home. When we do, we'll put them side by side, same size, same area, same condition, so you can judge the price yourself. If your old price was right, we'll say that too." },
  { q: "What happens in week one, with dates?", a: "Before anything goes live, you get a written launch plan. It has exact dates for photos, video, going live, the first open house and our first review of the results with you." },
  { q: "When will I hear from you every week?", a: "On the same day every week. You get a report with calls, showings, feedback from each showing and video views." },
  { q: "If it slows down, what's the plan besides a price cut?", a: "We go back through the showing feedback with you, then reach out directly to agents who have buyers looking for a home like yours. If we think the price has to move, we'll show you the comps that say so." },
];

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
          <h1 className="sp-title">Go ahead. Grade us.</h1>
          <p className="sp-lead gr-lead">Here are our answers to the five questions on your card. Write your grades on the card or tap them here, or <a href="#review">skip to the free second opinion</a>.</p>
          <GradeRows rows={ROWS} />
        </section>

        <section className="sp-section wrap" id="review">
          <h2 className="sp-h2 wl-h2">Did anyone ever tell you why it didn&rsquo;t sell?</h2>
          <p className="wl-sub sl-offer">We&rsquo;ll go through your old listing and tell you what we&rsquo;d change and what we&rsquo;d leave alone. If we think you should wait, we&rsquo;ll say that too. It&rsquo;s free, and you don&rsquo;t have to hire us.</p>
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
