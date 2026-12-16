"use client";
import { useState } from "react";

// Visitor-facing feedback form. Sends to the team only: Web3Forms (same key + team inboxes as the
// site's other forms) and /api/openhouse/feedback (Google Sheet copy when the webhook is set).
// Nothing is emailed to the visitor.

const RATINGS = [[1, "Not for me"], [2, "Not really"], [3, "It was ok"], [4, "Liked it"], [5, "Loved it"]];
const CONSULT = ["In person", "Over Zoom", "Either", "No thanks"];
const emailOk = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);

export default function FeedbackForm({ h, address, town, firstName, accessKey, teamEmails }) {
  const [f, setF] = useState({ rating: 0, comment: "", consult: "", alerts: false, name: firstName || "", email: "", phone: "", website: "" });
  const [err, setErr] = useState("");
  const [bad, setBad] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const where = [address, town].filter(Boolean).join(", ");

  async function go(e) {
    e.preventDefault();
    if (f.website) { setDone(true); return; } // honeypot
    const b = {};
    const email = f.email.trim();
    if (email && !emailOk(email)) b.email = 1;
    if (f.alerts && !email) b.email = 1;
    if (!f.rating && !f.comment.trim() && !f.consult && !f.alerts) {
      setBad(b); setErr("Pick a rating or answer one of the questions first."); return;
    }
    if (b.email) { setBad(b); setErr(f.alerts && !email ? "Add your email so we can send you new listings." : "That email doesn't look right."); return; }
    setBad({}); setErr(""); setBusy(true);

    const ratingLabel = f.rating ? f.rating + "/5 (" + RATINGS[f.rating - 1][1] + ")" : "Not given";
    const lines = [
      "Open house: " + (where || "Not given"),
      "",
      "Name: " + (f.name.trim() || "Not given"),
      "Email: " + (email || "Not given"),
      "Phone: " + (f.phone.trim() || "Not given"),
      "",
      "Rating: " + ratingLabel,
      "Thoughts: " + (f.comment.trim() || "Not given"),
      "Free buyer consultation: " + (f.consult || "Not answered"),
      "New listing email alerts: " + (f.alerts ? "Yes" : "No"),
    ].join("\n");
    const jobs = [];
    if (accessKey) {
      jobs.push(fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: accessKey,
          subject: "Open House Feedback: " + (where || "open house"),
          from_name: "DynamicDuoLI Open House",
          cc: teamEmails.join(","),
          replyto: email,
          botcheck: false,
          "Lead Type": "Open House Feedback",
          "Open House Address": address,
          "Open House Town": town,
          Name: f.name.trim(),
          Email: email,
          Phone: f.phone.trim(),
          Rating: ratingLabel,
          Thoughts: f.comment.trim(),
          "Free Buyer Consultation": f.consult,
          "New Listing Alerts": f.alerts ? "Yes" : "No",
          message: "New open house feedback:\n\n" + lines,
        }),
      }).catch(() => null));
    }
    jobs.push(fetch("/api/openhouse/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ h, ohAddress: address, ohTown: town, name: f.name.trim(), email, phone: f.phone.trim(), rating: f.rating, comment: f.comment.trim(), consult: f.consult, listingAlerts: f.alerts }),
    }).catch(() => null));
    await Promise.all(jobs);
    setBusy(false);
    setDone(true);
    try { window.scrollTo({ top: 0 }); } catch {}
  }

  return (
    <main className="ohk ohf">
      <header className="ohk-top">
        <a href="https://www.dynamicduoli.com" className="ohf-brandlink" aria-label="Dynamic Duo LI home">
          <img src="/logo.png" alt="Dynamic Duo LI" className="ohk-logo" />
          <span className="ohk-brand">Dynamic Duo LI<small>The Realty Advisors</small></span>
        </a>
      </header>
      {done ? (
        <section className="ohf-wrap ohf-thanks" role="status">
          <div className="ohk-check-big" aria-hidden="true">✓</div>
          <h1 className="ohk-h1">Thanks{f.name.trim() ? ", " + f.name.trim().split(/\s+/)[0] : ""}</h1>
          <p className="ohk-sub">We got your feedback.{f.consult && f.consult !== "No thanks" ? " We'll be in touch to set up your free buyer consultation." : ""}{f.alerts ? " We'll email you when we get a new listing." : ""}</p>
          <div className="ohf-links">
            <a className="ohk-submit ohf-link" href="https://www.dynamicduoli.com">Visit our website</a>
            <a className="ohk-ghost ohf-link" href="https://instagram.com/dynamicduoli" target="_blank" rel="noopener noreferrer">Follow us on Instagram</a>
          </div>
        </section>
      ) : (
        <section className="ohf-wrap">
          <div className="ohf-head">
            <span className="ohk-eyebrow">Open house feedback</span>
            <h1 className="ohk-h1">{firstName ? "Hi " + firstName + ", what did you think?" : "What did you think of the house?"}</h1>
            {address && <p className="ohf-addr"><b>{address}</b>{town && <span>{town}</span>}</p>}
          </div>
          <form className="ohk-card ohf-form" onSubmit={go} noValidate>
            <input type="text" name="website" value={f.website} onChange={set("website")} className="ohk-hp" tabIndex={-1} aria-hidden="true" autoComplete="off" />
            <div className="ohk-body">
              <fieldset className="ohk-fs">
                <legend className="ohk-label">{address ? "How did you like " + address + "?" : "How did you like the house?"}</legend>
                <div className="ohf-rating" role="radiogroup">
                  {RATINGS.map(([n, label]) => (
                    <button key={n} type="button" role="radio" aria-checked={f.rating === n} className={"ohf-rate" + (f.rating === n ? " on" : "")} onClick={() => setF((p) => ({ ...p, rating: p.rating === n ? 0 : n }))}>
                      <b>{n}</b><span>{label}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="ohf-field">
                <label className="ohk-label" htmlFor="ohf-comment">Your thoughts on the house</label>
                <textarea id="ohf-comment" className="ohk-input ohf-textarea" rows={4} maxLength={2000} value={f.comment} onChange={set("comment")} placeholder="What did you like? Anything that didn't work for you?" />
              </div>
              <fieldset className="ohk-fs ohf-field">
                <legend className="ohk-label">Interested in a free buyer consultation?</legend>
                <p className="ohf-hint">Sit down with us in person or over Zoom and we'll go over your search, what you can afford, and homes that fit.</p>
                <div className="ohf-consult">
                  {CONSULT.map((v) => (
                    <button key={v} type="button" className={"ohk-choice" + (f.consult === v ? " on" : "")} aria-pressed={f.consult === v} onClick={() => setF((p) => ({ ...p, consult: p.consult === v ? "" : v }))}>{v}</button>
                  ))}
                </div>
              </fieldset>
              <label className={"ohk-check ohf-field" + (f.alerts ? " on" : "")}>
                <input type="checkbox" checked={f.alerts} onChange={set("alerts")} />
                <span className="ohk-box" aria-hidden="true" />
                <span>Email me every time you get a new listing</span>
              </label>
              <div className="ohf-contact">
                <div><label className="ohk-label" htmlFor="ohf-name">Name</label><input id="ohf-name" className="ohk-input" value={f.name} onChange={set("name")} autoComplete="name" autoCapitalize="words" /></div>
                <div><label className="ohk-label" htmlFor="ohf-email">Email{f.alerts ? <em> *</em> : null}</label><input id="ohf-email" className={"ohk-input" + (bad.email ? " invalid" : "")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" value={f.email} onChange={set("email")} /></div>
                <div><label className="ohk-label" htmlFor="ohf-phone">Phone</label><input id="ohf-phone" className="ohk-input" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set("phone")} /></div>
              </div>
              {err && <p className="ohk-err" role="alert">{err}</p>}
              <button className="ohk-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send feedback"}</button>
              <p className="ohk-fine">We'll only use this to follow up about homes. We never sell your info.</p>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
