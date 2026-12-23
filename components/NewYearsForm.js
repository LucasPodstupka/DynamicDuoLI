"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { calendlyHref, cleanBucket } from "../lib/newyears";

// 2027 Next Steps form on /newyears (New Year's mailer). Sent privately to Nick, Jeff and Lucas
// through the same Web3Forms path and team inboxes as the homepage lead forms.
const INTENTS = [
  "Get an updated 2027 home value",
  "Schedule a phone call or in person meeting",
  "Thinking about selling and buying next",
  "Exploring renting out my home",
  "Just staying in touch for later in 2027",
];
const WAYS = ["Text", "Call", "Email"];

// Keep only simple characters so a tampered QR link can't inject anything into the email.
export { cleanBucket };

// The site has no analytics installed today. If any of the usual ones is added later, the mailer
// bucket is passed along; otherwise nothing happens.
function reportBucket(bucket) {
  if (!bucket || typeof window === "undefined") return;
  const data = { bucket, page: "newyears" };
  try { if (typeof window.gtag === "function") window.gtag("event", "newyears_mailer_visit", data); } catch (e) {}
  try { if (typeof window.fbq === "function") window.fbq("trackCustom", "NewYearsMailerVisit", data); } catch (e) {}
  try { if (typeof window.va === "function") window.va("event", { name: "newyears_mailer_visit", data }); } catch (e) {}
}

// Reads ?bucket= from the QR link. Only rendered inside <Suspense> (see page.js).
export function NewYearsFormWithBucket(props) {
  const params = useSearchParams();
  return <NewYearsForm {...props} bucket={cleanBucket(params.get("bucket"))} />;
}

// Only rendered inside <Suspense> (see page.js). The fallback is the same link without a bucket tag.
export function NewYearsCalendlyLink({ className, children }) {
  const params = useSearchParams();
  return (
    <a className={className} href={calendlyHref(params.get("bucket"))} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export default function NewYearsForm({ bucket = "", accessKey, teamEmails = [], fhNote = "" }) {
  const [state, setState] = useState({ kind: "", msg: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => { reportBucket(bucket); }, [bucket]);

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data = Object.fromEntries(fd.entries());
    const intents = fd.getAll("intent");
    const v = (k) => String(data[k] || "").trim();
    const bad = [];
    form.querySelectorAll("[required]").forEach((el) => {
      const ok = !!el.value.trim();
      el.classList.toggle("invalid", !ok);
      if (!ok) bad.push(el);
    });
    // Phone and email are each optional, but at least one is needed so we can follow up.
    const phoneEl = form.querySelector("[name=phone]");
    const emailEl = form.querySelector("[name=email]");
    const noContact = !v("phone") && !v("email");
    phoneEl.classList.toggle("invalid", noContact);
    emailEl.classList.toggle("invalid", noContact);
    const badEmail = !!v("email") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v("email"));
    if (badEmail) { emailEl.classList.add("invalid"); bad.push(emailEl); }
    if (bad.length) return setState({ kind: "err", msg: "Please fill in the required fields." });
    if (noContact) return setState({ kind: "err", msg: "Please enter a phone number or email address so we can follow up." });

    const done = () => { form.reset(); setState({ kind: "ok", msg: "Thank you. Your note went straight to Nick, Jeff and Lucas, and we will follow up within 24 hours." }); };
    if (data.botcheck || data.website) return done(); // honeypot
    setBusy(true);
    setState({ kind: "", msg: "" });
    const bucketLabel = bucket ? `Bucket ${bucket}` : "No bucket";
    const lines = [
      `Mailer bucket: ${bucketLabel}`,
      `Interested in: ${intents.length ? intents.join("; ") : "Not given"}`,
      `Full Name: ${v("name")}`,
      `Property Address: ${v("address")}`,
      `Phone: ${v("phone")}`,
      `Email: ${v("email")}`,
      `Preferred way to connect: ${v("preferred") || "Not given"}`,
      "",
      `Notes:\n${v("notes") || "(none)"}`,
    ].join("\n");
    // Only send replyto when an email was given, so Web3Forms accepts phone only submissions.
    const replyTo = v("email") ? { replyto: v("email") } : {};
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: accessKey,
          subject: `New Year's 2027 Next Steps (${bucketLabel}): ${v("name")} | DynamicDuoLI`,
          from_name: "DynamicDuoLI Website",
          cc: teamEmails.join(","),
          ...replyTo,
          botcheck: false,
          "Lead Type": "New Year's Mailer 2027",
          "Mailer bucket": bucketLabel,
          bucket: bucket || "",
          "Interested in": intents.join("; "),
          "Full Name": v("name"),
          "Property Address": v("address"),
          Phone: v("phone"),
          Email: v("email"),
          "Preferred way to connect": v("preferred") || "",
          Notes: v("notes"),
          message: `New Year's mailer inquiry from dynamicduoli.com/newyears:\n\n${lines}`,
        }),
      });
      const out = await res.json();
      if (!out.success) throw new Error(out.message || "Submit failed");
      done();
    } catch (err) {
      setState({ kind: "err", msg: "Something went wrong. Please call or text us directly." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form-card wl-form ny-form">
      <div className="form-card-head">
        <h3 className="form-title">Tell us what you are thinking.</h3>
        <p className="form-sub wl-form-sub">This goes privately to Nick, Jeff and Lucas.</p>
      </div>
      <form className="lead-form" onSubmit={onSubmit} noValidate data-intent="newyears">
        <input type="hidden" name="bucket" value={bucket} readOnly />
        <div className="fields">
          <fieldset className="field field-full">
            <legend className="field-label">What can we help with? <span className="wl-opt">(pick any that fit)</span></legend>
            <div className="radios ny-pills">
              {INTENTS.map((t) => (
                <label className="radio" key={t}><input type="checkbox" name="intent" value={t} /><span>{t}</span></label>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label className="field-label" htmlFor="ny-name">Full name <span className="req">*</span></label>
            <input id="ny-name" className="ctrl" type="text" name="name" autoComplete="name" required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ny-address">Property address <span className="req">*</span></label>
            <input id="ny-address" className="ctrl" type="text" name="address" autoComplete="street-address" required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ny-phone">Phone</label>
            <input id="ny-phone" className="ctrl" type="tel" name="phone" autoComplete="tel" inputMode="tel" aria-describedby="ny-contact-note" />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="ny-email">Email</label>
            <input id="ny-email" className="ctrl" type="email" name="email" autoComplete="email" aria-describedby="ny-contact-note" />
          </div>
          <p className="field field-full ny-contact-note" id="ny-contact-note">Enter either a phone number or an email address, whichever you prefer.</p>
          <fieldset className="field field-full">
            <legend className="field-label">Preferred way to connect</legend>
            <div className="radios">
              {WAYS.map((w) => (
                <label className="radio" key={w}><input type="radio" name="preferred" value={w} /><span>{w}</span></label>
              ))}
            </div>
          </fieldset>
          <div className="field field-full">
            <label className="field-label" htmlFor="ny-notes">Notes <span className="wl-opt">(optional)</span></label>
            <textarea id="ny-notes" className="ctrl" name="notes" rows="3" placeholder="Anything you would like us to know." />
          </div>
          <div className="wl-hp" aria-hidden="true">
            <label>Leave this empty<input type="checkbox" name="botcheck" tabIndex={-1} autoComplete="off" /></label>
            <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>
        </div>
        <div className="ny-fh" dangerouslySetInnerHTML={{ __html: fhNote }} />
        <button className="submit" type="submit" disabled={busy}>{busy ? "Sending\u2026" : <>Send to our team <span className="arr">&rarr;</span></>}</button>
        <p className="micro">Sent privately to Nick, Jeff and Lucas. <a className="privacy-link" href="/privacy">Privacy policy</a></p>
        <p className={`form-status ${state.kind}`} aria-live="polite">{state.msg}</p>
      </form>
    </div>
  );
}
