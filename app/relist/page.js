import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import ListingCard from "../../components/ListingCard";
import DealRail from "../../components/DealRail";
import { SlTracker, SlFamiliar, SlForm } from "../../components/SecondLook";
import { shortMoney } from "../../lib/listings";
import { siteStats } from "../../lib/site-stats";
import { IG_HTML, IG_EXPLAIN, teamHtmlWithTitles, welcomeQuotes, currentDeals, recentSold, teamOfficeCurrent } from "../../lib/proof-blocks";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../lib/web3forms";
import Image from "next/image";
import STORIES from "../../data/second-look-stories.json";
import "../site-pages.css";
import "../listings/listings.css";
import "../welcome/welcome.css";
import "./relist.css";

// /relist: hidden page for owners whose listing expired or was withdrawn with another agent.
// General for everyone (no personalization, Lucas Dec 8). Not in the nav, footer or sitemap; never
// indexed. /second-look permanently redirects here (next.config.js).

const TITLE = "Your home didn't sell. Here's what we'd do differently.";
const DESC = "See how Team Dynamic gets expired listings sold on Long Island, plus our recent results.";
const OG_IMAGE = { url: "/og-relist.jpg", type: "image/jpeg", width: 1200, height: 630, alt: "Your home didn't sell. Here's what we'd do differently. Team Dynamic: Nick, Jeff and Lucas." };
export const metadata = {
  title: TITLE,
  description: DESC,
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/relist" },
  openGraph: { url: "/relist", title: TITLE, description: DESC, siteName: "Dynamic Duo LI", type: "website", locale: "en_US", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESC, images: [OG_IMAGE] },
};


const PAINS = [
  { pain: "They posted it on the MLS and did nothing else.", fix: "We vetted over 40 photographers, so your home gets pro photos, drone shots and real sunset twilight photos. Then a speed tour and a full walkthrough on @dynamicduoli, email blasts to New York City realtors, and neighborhood mailers that land on launch day." },
  { pain: "The process felt chaotic and unorganized.", fix: "You get a written launch plan with exact dates for photos, video, live date, first open house and first review of results. You always know what's next." },
  { pain: "They did not have a clear strategy.", fix: "Before anything goes live, we sit down with you on price, timing and who we're targeting, and write it all down. Three full-time agents work your listing for the price of one." },
  { pain: "Your realtor didn't communicate.", fix: "Every listing gets a weekly report on the same day each week, so you never have to chase us. With three full-time agents, your calls get answered." },
  { pain: "You didn't know how many calls they were getting, and you were never given feedback.", fix: "We track every open house visitor and every agent who shows the home, and feedback from each showing comes back to you in the weekly report. If momentum slows, we reverse prospect to agents with matching buyers." },
  { pain: "They kept saying the price was the problem, with no evidence.", fix: "We show you the comps side by side, same size, same area, same condition, so you can see the math yourself. If the price has to move, you'll see exactly why." },
];

const FIXES = [
  {
    title: "The best photos on Long Island",
    answers: "They posted it on the MLS and did nothing else.",
    body: "We vetted over 40 photographers to find the best on Long Island. Every home gets professional photos, inside and out, plus drone shots and real sunset twilight photos. The twilight shots are shot at sunset and never edited in.",
  },
  {
    title: "Instagram walkthroughs, pushed to Long Island",
    answers: "They posted it on the MLS and did nothing else.",
    body: "We film a quick speed tour and a full room-by-room walkthrough for @dynamicduoli. Our videos have been viewed hundreds of thousands of times by people already watching Long Island homes. When a buyer comments the keyword on the video, we automatically send the listing details straight to their phone.",
  },
  {
    title: "City agents hear about your home",
    answers: "They posted it on the MLS and did nothing else.",
    body: "We run email campaigns to New York City realtors who aren't on our MLS. A lot of city buyers are moving out to Long Island, and this puts your home in front of them.",
  },
  {
    title: "Your neighborhood hears first",
    answers: "They posted it on the MLS and did nothing else.",
    body: "Before your home goes live, we mail the neighborhood around it, so the mailers land on launch day. Neighbors often know someone looking to move onto the block, and this gives them the first heads up.",
  },
  {
    title: "You always know what's happening",
    answers: "Your realtor didn't communicate. You never knew how many calls came in or got feedback.",
    body: "We track every person who walks through an open house and every agent who shows the home. Every week you get a report with calls, showings, feedback from each showing, and video views, on the same day each week. If momentum slows, we reverse prospect and reach out to the agents with matching buyers.",
  },
  {
    title: "A plan, real comps, and a team of three",
    answers: "Chaotic process. No clear strategy. Price blamed with no evidence.",
    body: "Before anything goes live, we sit down with you and put it in writing: price, timing, and a launch plan with dates. We show you the comps side by side, same size, same area, same condition. If the price has to move, you'll see exactly why. If it doesn't, we'll say that too. And you get three full-time agents working your listing for the price of one, so calls get answered and nothing falls through the cracks.",
  },
];

const FAQ = [
  ["Can I relist right away?", "Once your agreement with the other agent has ended, yes. The better question is whether to relist the same way. We start with the free review, so you relaunch with a plan and not a repeat."],
  ["Do I have to drop my price?", "Not automatically. We show you the comps side by side. If the price has to move, you'll see why and by how much. If it doesn't, we'll tell you that."],
  ["What if I want to wait until spring?", "That can be a smart move, and we'll tell you if we think it is. The review is free either way. You can have the plan in hand and decide when to go."],
  ["I'm still under contract with my agent. Can you help?", "We can't discuss listing your home until your agreement with them ends. When it does, we'd be glad to talk."],
  ["Does the review cost anything?", "No. It's free, and there's no obligation to hire us."],
];

// Team cards without their round call icons: on this page the form is the only contact option.
const TEAM_HTML = teamHtmlWithTitles().replace(/<a\b[^>]*href="(?:tel|sms):[^"]*"[^>]*>[\s\S]*?<\/a>/gi, "");

// The only call to action on this page: scroll to the free-review form.
function FormCta({ ghost = false, children = "Get a free second opinion" }) {
  return (
    <div className="sl-ctas">
      <a className={`sp-btn${ghost ? " ghost" : ""}`} href="#review">{children}</a>
    </div>
  );
}

export default function Relist() {
  const d = siteStats();
  const ZILLOW_REVIEWS = d.zillowReviewsWithoutLucas;
  // Cards never show the MLS description, so leave it out of the page payload.
  const card = ({ description, ...l }) => l;
  // Team deals plus office listings co-listed by Lucas, Nick or Jeff (e.g. 1837 Dogwood Lane).
  const seen = new Set();
  const current = [...currentDeals(), ...teamOfficeCurrent()].filter((l) => !seen.has(l.mls) && seen.add(l.mls))
    .sort((a, b) => (a.status === "Active" ? 0 : 2) + (a.photos && a.photos.length ? 0 : 1) - ((b.status === "Active" ? 0 : 2) + (b.photos && b.photos.length ? 0 : 1)))
    .map(card);
  const sold = recentSold().map(card);
  const activeN = current.filter((l) => l.status === "Active").length;
  const pendingN = current.length - activeN;
  const stories = STORIES.stories.filter((s) => !s.hidden);
  const showStories = stories.length > 0;
  return (
    <>
      <SiteHeader hideCalls />
      <SlTracker />
      <main className="sp wl sl" id="main">
        {/* 1. Hero: /welcome's hero layout (copy + jump pills on the left, 2x2 stat tiles on the right on desktop) */}
        <section className="sp-hero wrap wl-hero">
          <span className="eyebrow">Dynamic Duo LI</span>
          <h1 className="sp-title">You listed your house with a realtor, but the value wasn&rsquo;t there</h1>
          <p className="sp-lead wl-lead sl-sub">It&rsquo;s not your fault. And it&rsquo;s fixable. If your home came off the market without a sale, you don&rsquo;t need a pep talk. You need to see what went wrong and what a real plan looks like. We&rsquo;ll show you, free.</p>
          <FormCta />
          <div className="sp-stats wl-stats">
            <div className="sp-stat"><b>{d.allTime.count}</b><span>Homes sold · since {d.allTime.since}</span></div>
            <div className="sp-stat"><b>{shortMoney(d.allTime.volume)}</b><span>Sold volume · since {d.allTime.since}</span></div>
            <div className="sp-stat"><b>{d.last12.count}</b><span>Homes sold · last 12 mo</span></div>
            <div className="sp-stat"><b>{ZILLOW_REVIEWS}</b><span>Zillow reviews</span></div>
          </div>
          <nav className="wl-jump" aria-label="On this page">
            <a href="#team">Team</a><a href="#familiar">Sound familiar?</a><a href="#instead">What we do</a>{showStories && <a href="#stories">Before &amp; after</a>}<a href="#instagram">Videos</a><a href="#current">Listings</a><a href="#sold">Sold</a><a href="#reviews">Reviews</a><a href="#review">Free review</a>
          </nav>
        </section>

        {/* 2. Team: directly under the hero, like /welcome's "Who we are / The team" (Lucas, Dec 7) */}
        <section className="sp-section wrap" id="team">
          <span className="eyebrow">Who we are</span>
          <h2 className="sp-h2 wl-h2">Meet Team Dynamic.</h2>
          <p className="wl-sub">Nick and Jeff, the Dynamic Duo, and Lucas Podstupka.</p>
          <div className="wl-team" dangerouslySetInnerHTML={{ __html: TEAM_HTML }} />
        </section>

        {/* 3. Sound familiar? + tailored reply */}
        <section className="sp-section wrap" id="familiar">
          <h2 className="sp-h2 wl-h2">Sound familiar?</h2>
          <p className="wl-sub">Check off what happened to you.</p>
          <SlFamiliar items={PAINS} />
        </section>

        {/* 4. What we do instead */}
        <section className="sp-section wrap" id="instead">
          <span className="eyebrow">See how we work</span>
          <h2 className="sp-h2 wl-h2">Here&rsquo;s what we do instead</h2>
          <p className="wl-sub">Every problem above has a fix. Here they are, one by one.</p>
          <ol className="sl-fixes">
            {FIXES.map((f) => (
              <li className="sl-fix" key={f.title}>
                <h3 className="sl-fix-title">{f.title}</h3>
                <p className="sl-ours">{f.body}</p>
                <p className="sl-pain"><span>Fixes:</span> {f.answers}</p>
              </li>
            ))}
          </ol>
          <div className="sp-cta"><a className="sp-btn" href="#review">Get a free second opinion</a></div>
        </section>

        {/* 5. Before and after */}
        {showStories && (
          <section className="sp-section wrap" id="stories">
            <h2 className="sp-h2 wl-h2">Homes that came off the market, then sold with us.</h2>
            <p className="wl-sub">These owners were where you might be right now. Here&rsquo;s what happened next.</p>
            <div className="sl-stories">
              {stories.map((s) => (
                <article className="sl-story" key={s.id}>
                  {s.image && (
                    <div className="sl-story-photo">
                      <Image src={s.image} alt={s.imageAlt || `Front of the home at ${s.address}, ${s.town}`} fill sizes="(max-width: 767px) calc(100vw - 68px), (max-width: 1023px) calc(50vw - 56px), 300px" loading="lazy" />
                    </div>
                  )}
                  <h3 className="sl-story-addr">{s.address}, <span>{s.town}</span></h3>
                  <dl>
                    <dt>Before</dt><dd>{s.before}</dd>
                    <dt>What we changed</dt><dd>{s.noWalkthrough ? STORIES.changed_no_video : STORIES.changed}</dd>
                    <dt>Result</dt><dd className="sl-result">{s.result}</dd>
                  </dl>
                  {s.walkthroughUrl && (
                    <a className="sl-story-video" href={s.walkthroughUrl} target="_blank" rel="noopener noreferrer">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
                      Watch the walkthrough
                    </a>
                  )}
                </article>
              ))}
            </div>
            <p className="sl-disclaimer">Sale figures come from the MLS. Your results will depend on your home, your price, and the market.</p>
          </section>
        )}

        {/* 6. Walkthrough videos (the shared /welcome block) */}
        <div className="wl-ig" dangerouslySetInnerHTML={{ __html: IG_HTML.replace("<!--IG-EXPLAIN-->", IG_EXPLAIN) }} />

        {/* 7. Current listings: same as /welcome #current */}
        <section className="sp-section wrap" id="current">
          <span className="eyebrow">Current deals</span>
          <h2 className="sp-h2 wl-h2">On the market &amp; under contract</h2>
          <p className="wl-sub">{activeN} active · {pendingN} pending, including buyers we&rsquo;re representing.</p>
          <DealRail label="Current deals">{current.map((l, i) => <ListingCard key={l.mls} l={l} idx={i} />)}</DealRail>
        </section>

        {/* 8. Sold: same as /welcome #sold */}
        <section className="sp-section wrap" id="sold">
          <span className="eyebrow">Past deals</span>
          <h2 className="sp-h2 wl-h2">Recently sold</h2>
          <p className="wl-sub">
            {d.last12.count} homes and {shortMoney(d.last12.volume)} sold in the last 12 months; {d.allTime.count} homes and {shortMoney(d.allTime.volume)} since {d.allTime.since}.
          </p>
          <DealRail label="Recently sold homes">{sold.map((l, i) => <ListingCard key={l.mls} l={l} idx={i} />)}</DealRail>
          <div className="sp-cta"><a className="sp-btn ghost" href="/listings">See every listing and sale &rarr;</a></div>
        </section>

        {/* 9. Reviews */}
        <section className="sp-section wrap wl-reviews" id="reviews">
          <span className="eyebrow">Client reviews</span>
          <h2 className="sp-h2 wl-h2">In their words.</h2>
          <p className="wl-sub">{ZILLOW_REVIEWS} Zillow reviews. A few recent notes, in their own words.</p>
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

        {/* 10. The offer + form: /welcome's feedback layout (heading left, form card right on desktop) */}
        <section className="sp-section wrap" id="review">
          <h2 className="sp-h2 wl-h2">Find out why it didn&rsquo;t sell. Free.</h2>
          <p className="wl-sub sl-offer">We&rsquo;ll look at your old listing&rsquo;s photos, price history, and days on market. Then we&rsquo;ll show you what we&rsquo;d change. No pressure, no obligation.</p>
          <div className="sl-get">
            <p className="sl-get-h">What you get:</p>
            <ul>
              <li>A plain-English read on what held your listing back</li>
              <li>Comps side by side, so you can judge the price yourself</li>
              <li>A written plan with dates, if you want to try again</li>
            </ul>
          </div>
          <p className="sl-note">If you&rsquo;re currently under a listing agreement with another agent, we can&rsquo;t talk about listing your home until it ends.</p>
          <SlForm accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} />
        </section>

        {/* 11. FAQ */}
        <section className="sp-section wrap" id="faq">
          <h2 className="sp-h2 wl-h2">FAQ</h2>
          <div className="sl-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 12. Closing CTA: form only */}
        <section className="sp-section wrap sl-final" id="final">
          <h2 className="sp-h2 wl-h2">Ready for a second opinion?</h2>
          <FormCta />
          <ul className="sl-contact">
            <li>Email: <a href="mailto:dynamicduoli@therealtyadvisors.com">dynamicduoli@therealtyadvisors.com</a></li>
            <li>The Realty Advisors, 3341 Park Ave, Wantagh, NY</li>
          </ul>
        </section>
      </main>
      <SiteFooter hidePhone />
    </>
  );
}
