"use client";
import { useEffect, useRef, useState } from "react";
import { setPains, usePains } from "../lib/sl-store";

// Client pieces for /second-look. They only ever receive the one visitor's own code,
// address and first name as props (looked up on the server), never the codes table.

function send(event, code) {
  try {
    fetch("/api/second-look/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, code: code || "" }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

// Logs one "open" per real page view, and a "call_tap" on any call or text link.
export function SlTracker({ code }) {
  const sent = useRef(false);
  useEffect(() => {
    if (!sent.current) { sent.current = true; send("open", code); }
    const onClick = (e) => {
      const a = e.target.closest && e.target.closest('a[href^="tel:"], a[href^="sms:"]');
      if (a) send("call_tap", code);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [code]);
  return null;
}

function goToReview(e) {
  const el = document.getElementById("review");
  if (!el) return;
  e.preventDefault();
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

// "Sound familiar?" checklist. What they check drives a tailored response card below it,
// and is passed on (as a summary, never touching their typed notes) to the form.
export function SlFamiliar({ items }) {
  const [on, setOn] = useState(() => items.map(() => false));
  const toggle = (i) => {
    const next = on.map((v, j) => (j === i ? !v : v));
    setOn(next);
    setPains(items.filter((_, j) => next[j]).map((x) => x.pain));
  };
  const picked = items.filter((_, i) => on[i]);
  return (
    <>
      <ul className="sl-check" role="list">
        {items.map((it, i) => (
          <li key={it.pain}>
            <label className={`sl-check-item${on[i] ? " on" : ""}`}>
              <input type="checkbox" checked={on[i]} onChange={() => toggle(i)} />
              <span className="sl-box" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              </span>
              <span className="sl-check-text">{it.pain}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="sl-reply" aria-live="polite">
        {picked.length === 0 ? (
          <p className="sl-close">If you checked even one, check it above to see how we fix it, or <a href="#review" onClick={goToReview}>jump straight to your free review</a>.</p>
        ) : (
          <div className="sl-reply-card">
            <h3 className="sl-reply-h">Here&rsquo;s how we fix {picked.length === 1 ? "that" : "those"}.</h3>
            <ul>
              {picked.map((it) => (
                <li key={it.pain}><b>{it.pain}</b><span>{it.fix}</span></li>
              ))}
            </ul>
            <a className="sp-btn" href="#review" onClick={goToReview}>Get my free review for these</a>
          </div>
        )}
      </div>
    </>
  );
}

// Tabs: every panel stays in the page HTML (inactive ones are just hidden), so nothing is
// lost for search or screen readers. Showing a tab fires a resize so carousels re-measure.
export function SlTabs({ tabs }) {
  const [active, setActive] = useState(tabs[0].id);
  const bar = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const id = requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    return () => cancelAnimationFrame(id);
  }, [active]);
  const pick = (id) => {
    setActive(id);
    const r = bar.current && bar.current.getBoundingClientRect();
    if (r && r.top < 70) bar.current.scrollIntoView({ block: "start" });
  };
  const onKey = (e) => {
    const i = tabs.findIndex((x) => x.id === active);
    const n = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % tabs.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i + tabs.length - 1) % tabs.length : -1;
    if (n < 0) return;
    e.preventDefault();
    pick(tabs[n].id);
    const b = bar.current.querySelectorAll('[role="tab"]')[n];
    if (b) b.focus();
  };
  return (
    <div className="sl-tabs">
      <div className="sl-tabbar" role="tablist" aria-label="See how we work" ref={bar} onKeyDown={onKey}>
        {tabs.map((tb) => (
          <button key={tb.id} type="button" role="tab" id={`sl-tab-${tb.id}`} aria-selected={active === tb.id} aria-controls={`sl-panel-${tb.id}`} tabIndex={active === tb.id ? 0 : -1} className={`sl-tab${active === tb.id ? " on" : ""}`} onClick={() => pick(tb.id)}>
            {tb.label}
          </button>
        ))}
      </div>
      {tabs.map((tb) => (
        <div key={tb.id} className="sl-panel" role="tabpanel" id={`sl-panel-${tb.id}`} aria-labelledby={`sl-tab-${tb.id}`} hidden={active !== tb.id}>
          {tb.content}
        </div>
      ))}
    </div>
  );
}

const TIMES = ["Morning", "Afternoon", "Evening", "Anytime"];

export function SlForm({ accessKey, teamEmails = [], code = "", address = "", firstName = "" }) {
  const [state, setState] = useState({ kind: "", msg: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const pains = usePains();
  const started = useRef(false);
  const onStart = () => { if (!started.current) { started.current = true; send("form_started", code); } };

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form).entries());
    if (d.botcheck || d.website) return setDone(true); // honeypot
    const phone = (d.phone || "").trim();
    if (phone.replace(/\D/g, "").length < 10) return setState({ kind: "err", msg: "Please enter a phone number with area code." });
    setBusy(true);
    setState({ kind: "", msg: "" });
    const addr = (d.address || "").trim();
    const name = (d.name || "").trim();
    const lines = [
      `Property address: ${addr || "Not given"}`,
      `Name: ${name || "Not given"}`,
      `Phone: ${phone}`,
      `Best time to call: ${d.bestTime || "Not given"}`,
      `Link code: ${code || d.code || "None (no personal link)"}`,
      `What they checked on the page: ${pains.length ? pains.join(" | ") : "Nothing checked"}`,
      "",
      `Anything you want us to know?\n${(d.notes || "").trim() || "(nothing added)"}`,
    ].join("\n");
    const sheet = fetch("/api/second-look/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: d.code || code, address: addr, name, phone, bestTime: d.bestTime || "", notes: d.notes || "", checked: pains.join(" | ") }),
    }).catch(() => {});
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: accessKey,
          subject: addr ? `Second Look request: ${addr}` : "Second Look request",
          from_name: "DynamicDuoLI Website",
          cc: teamEmails.join(","),
          botcheck: false,
          "Lead Type": "Second Look request",
          "Property address": addr,
          Name: name,
          Phone: phone,
          "Best time to call": d.bestTime || "",
          Code: code || d.code || "",
          "What they checked": pains.join(" | "),
          message: `Free "Why didn't it sell?" review request from /second-look:\n\n${lines}`,
        }),
      });
      const out = await res.json();
      if (!out.success) throw new Error(out.message || "Submit failed");
      await sheet;
      setDone(true);
    } catch {
      setState({ kind: "err", msg: "Something went wrong. Please call or text Nick at 516-404-9544." });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="form-card wl-form sl-form sl-done" role="status">
        <p className="sl-done-msg"><b>Got it. We&rsquo;ll call you at the time you picked.</b></p>
      </div>
    );
  }

  return (
    <div className="form-card wl-form sl-form">
      <div className="form-card-head">
        <h3 className="form-title">Tell us where to call.</h3>
      </div>
      <form className="lead-form" onSubmit={onSubmit} onFocus={onStart} onInput={onStart} noValidate>
        <div className="fields">
          <div className="field field-full">
            <label className="field-label" htmlFor="sl-address">Property address</label>
            <input id="sl-address" className="ctrl" type="text" name="address" autoComplete="street-address" defaultValue={address} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="sl-name">Your name</label>
            <input id="sl-name" className="ctrl" type="text" name="name" autoComplete="name" defaultValue={firstName} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="sl-phone">Phone number</label>
            <input id="sl-phone" className="ctrl" type="tel" name="phone" autoComplete="tel" inputMode="tel" required />
          </div>
          <fieldset className="field field-full">
            <legend className="field-label">Best time to call</legend>
            <div className="radios">
              {TIMES.map((t) => (
                <label className="radio" key={t}><input type="radio" name="bestTime" value={t} /><span>{t}</span></label>
              ))}
            </div>
          </fieldset>
          {pains.length > 0 && (
            <div className="field field-full sl-picked">
              <span className="field-label">What you checked (Nick and Jeff will see this)</span>
              <ul>{pains.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          <div className="field field-full">
            <label className="field-label" htmlFor="sl-notes">Anything you want us to know? <span className="wl-opt">(optional)</span></label>
            <textarea id="sl-notes" className="ctrl" name="notes" rows="4" />
          </div>
          <input type="hidden" name="code" value={code} />
          <div className="wl-hp" aria-hidden="true">
            <label>Leave this empty<input type="checkbox" name="botcheck" tabIndex={-1} autoComplete="off" /></label>
            <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>
        </div>
        <button className="submit" type="submit" disabled={busy}>{busy ? "Sending\u2026" : <>Send my free review request <span className="arr">&rarr;</span></>}</button>
        <p className="micro sl-consent">By submitting, you agree Dynamic Duo LI can call or text you about your home. Message and data rates may apply. Reply STOP to opt out of texts.</p>
        <p className="micro">This goes privately to Nick and Jeff, never on the website.</p>
        <p className={`form-status ${state.kind}`} aria-live="polite">{state.msg}</p>
      </form>
    </div>
  );
}
